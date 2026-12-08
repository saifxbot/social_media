import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { emitServerAnalyticsEvent } from '@/lib/analytics/server-event';
import { EVENTS } from '@/lib/analytics-events';

/**
 * Confirm subscriber status when the client reaches a qualified playback.
 * The client never supplies the creator identity or follower state.
 */
export async function POST(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const body = await request.json().catch(() => null);
    const videoId = body?.videoId;
    const playbackId = body?.playbackId;
    if (
      !Number.isSafeInteger(videoId) ||
      videoId <= 0 ||
      typeof playbackId !== 'string' ||
      !/^[A-Za-z0-9._-]{8,100}$/.test(playbackId)
    )
      return NextResponse.json({ error: 'Invalid qualified view' }, { status: 400 });

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: {
        id: true,
        status: true,
        visibility: true,
        moderationStatus: true,
        channel: { select: { id: true, ownerId: true } },
      },
    });
    if (
      !video ||
      video.status !== 'READY' ||
      video.visibility !== 'PUBLIC' ||
      video.moderationStatus !== 'ACTIVE' ||
      !video.channel ||
      video.channel.ownerId === userId
    )
      return NextResponse.json({ eligible: false });

    const subscription = await prisma.subscription.findUnique({
      where: { channelId_userId: { channelId: video.channel.id, userId } },
      select: { id: true },
    });
    if (subscription) return NextResponse.json({ eligible: false });

    emitServerAnalyticsEvent({
      event_name: EVENTS.QUALIFIED_NON_FOLLOWER_VIEW,
      user_id: userId,
      content_id: String(video.id),
      creator_id: video.channel.ownerId,
      properties: { playback_id: playbackId, metric_version: 1, metric_source: 'server_verified' },
    });
    return NextResponse.json({ eligible: true });
  } catch (error) {
    console.error('[follower-conversion/eligible-view] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
