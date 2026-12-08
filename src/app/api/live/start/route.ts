import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import prisma from '@/lib/prisma/prisma';
import { createId } from '@paralleldrive/cuid2';
import { rejectIfFeatureDisabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

/**
 * POST /api/live/start
 *
 * Creates a new live stream session for the authenticated channel owner.
 * Returns the stream key and WebRTC signaling URL for the broadcaster.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;
    const disabled = await rejectIfFeatureDisabled(FeatureFlagKey.LIVE_STREAMING_ENABLED);
    if (disabled) return disabled;

    const body = await request.json();
    const { title, description, visibility } = body;

    if (!title || typeof title !== 'string' || title.trim().length === 0) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
    const titleMod = await moderateContent(title.trim());
    if (!titleMod.allowed) {
      return NextResponse.json({ errorMessage: getModerationErrorMessage(titleMod) }, { status: 422 });
    }

    if (description && typeof description === 'string' && description.trim().length > 0) {
      const descMod = await moderateContent(description.trim());
      if (!descMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(descMod) }, { status: 422 });
      }
    }

    // Find the user's channel — only channel owners can go live
    const channel = await prisma.channel.findFirst({
      where: { ownerId: userId },
      select: { id: true, handle: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'You must have a channel to go live' }, { status: 403 });
    }

    // Auto-end any stale/active streams on this channel to prevent connection blocking
    await prisma.liveStream.updateMany({
      where: {
        channelId: channel.id,
        status: { in: ['PENDING', 'LIVE'] },
      },
      data: {
        status: 'ENDED',
        endedAt: new Date(),
      },
    });

    // Generate a unique stream key
    const streamKey = createId();

    // Create the Post and LiveStream records inside a transaction
    const { liveStream } = await prisma.$transaction(async (tx) => {
      const post = await tx.post.create({
        data: {
          userId,
          content: title.trim(),
          description: description?.trim() || null,
          postType: 'LIVE',
          visibility: visibility || 'PUBLIC',
        },
      });

      const stream = await tx.liveStream.create({
        data: {
          channelId: channel.id,
          userId,
          title: title.trim(),
          description: description?.trim() || null,
          streamKey,
          status: 'PENDING',
          visibility: visibility || 'PUBLIC',
          postId: post.id,
        },
      });

      return { post, liveStream: stream };
    });

    // Build WebRTC signaling URL for the broadcaster
    const signalingBase = process.env.NEXT_PUBLIC_OME_WEBRTC_SIGNALING_URL || 'ws://localhost:3334';
    const webrtcUrl = `${signalingBase}/live/${streamKey}`;

    return NextResponse.json({
      streamId: liveStream.id,
      streamKey,
      webrtcUrl,
      channelHandle: channel.handle,
      status: 'PENDING',
      postId: liveStream.postId,
    });
  } catch (error) {
    console.error('Error starting live stream:', error);
    return NextResponse.json({ error: 'Failed to start live stream' }, { status: 500 });
  }
}
