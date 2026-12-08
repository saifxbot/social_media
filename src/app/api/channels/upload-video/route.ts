import { NextRequest, NextResponse } from 'next/server';
import { auth } from '@/auth';
import { getUserId } from '@/lib/auth/getUserId';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import prisma from '@/lib/prisma/prisma';
import { saveChannelVideoFile } from '@/lib/storage/saveChannelVideoFile';
import { VideoCleanupService } from '@/features/channels/services/VideoCleanupService';
import { z } from 'zod';
import { checkRateLimit } from '@/lib/rate-limit/redisLimiter';
import { RateLimitAction } from '@/types/definitions';
import { queueVideoTranscode } from '@/lib/redis/videoQueue';
import { VideoCategory } from '@prisma/client';

const uploadVideoSchema = z.object({
  title: z.string().min(1, 'Title is required').max(200),
  description: z.string().max(5000).optional(),
  visibility: z.enum(['PUBLIC', 'PRIVATE', 'UNLISTED']).default('PUBLIC'),
  channelId: z.string().min(1, 'Channel ID is required'),
  video: z.instanceof(Blob),
  thumbnail: z.instanceof(Blob).optional(),
});

export async function POST(req: NextRequest) {
  let videoId: number | undefined;
  let videoPath: string | undefined;
  let thumbnailPath: string | undefined;

  try {
    const userId = await getUserId(req);

    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(userId);
    if (blocked) return blocked;

    const ip = req.headers.get('x-forwarded-for')?.split(',')[0] || 'unknown';
    const ipHash = Buffer.from(ip).toString('base64');
    const rate = await checkRateLimit({ action: RateLimitAction.VIDEO_UPLOAD, userId: userId, ipHash });
    if (!rate.allowed) {
      return NextResponse.json(
        {
          error: 'Too many requests',
          retryAfter: rate.retryAfter,
        },
        { status: 429 },
      );
    }

    const formData = await req.formData();

    const title = formData.get('title') as string;
    const description = formData.get('description') as string | null;
    const category = (formData.get('category') as VideoCategory) ?? 'ENTERTAINMENT';
    const visibility = (formData.get('visibility') as 'PUBLIC' | 'PRIVATE' | 'UNLISTED') || 'PUBLIC';
    const channelId = parseInt(formData.get('channelId') as string);
    const videoFile = formData.get('video') as Blob | null;
    const thumbnailFile = formData.get('thumbnail') as Blob | null;

    if (!title) {
      return NextResponse.json({ error: 'Title is required' }, { status: 400 });
    }

    const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
    const titleModeration = await moderateContent(title);
    if (!titleModeration.allowed) {
      return NextResponse.json({ error: `Title: ${getModerationErrorMessage(titleModeration)}` }, { status: 422 });
    }

    if (description && description.trim()) {
      const descModeration = await moderateContent(description);
      if (!descModeration.allowed) {
        return NextResponse.json({ error: `Description: ${getModerationErrorMessage(descModeration)}` }, { status: 422 });
      }
    }

    if (!channelId || isNaN(channelId)) {
      return NextResponse.json({ error: 'Valid channel ID is required' }, { status: 400 });
    }

    if (!videoFile) {
      return NextResponse.json({ error: 'Video file is required' }, { status: 400 });
    }

    const channel = await prisma.channel.findUnique({
      where: { id: channelId },
      select: { ownerId: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    if (channel.ownerId !== userId) {
      return NextResponse.json({ error: 'You do not own this channel' }, { status: 403 });
    }

    const VALID_CATEGORIES = new Set(Object.values(VideoCategory));

    if (!VALID_CATEGORIES.has(category as VideoCategory)) {
      return Response.json({ error: 'Invalid category' }, { status: 400 });
    }

    const { videoFileName, thumbnailFileName, duration } = await saveChannelVideoFile({
      video: videoFile,
      thumbnail: thumbnailFile || undefined,
    });

    videoPath = videoFileName;
    thumbnailPath = thumbnailFileName || undefined;

    const video = await prisma.video.create({
      data: {
        title,
        description: description || null,
        category,
        visibility,
        status: 'UPLOADING',
        uploaderId: userId,
        channelId,
        originalFile: videoFileName,
        thumbnail: thumbnailFileName || null,
        duration,
      },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnail: true,
        duration: true,
        status: true,
        visibility: true,
        createdAt: true,
      },
    });

    videoId = video.id;

    await prisma.videoStats.create({
      data: {
        videoId: video.id,
      },
    });

    await queueVideoTranscode(video.id, videoFileName);
    console.log(`[Upload] Queued video ${video.id} for transcoding`);

    return NextResponse.json({
      success: true,
      video: {
        ...video,
        status: 'PROCESSING',
      },
    });
  } catch (error) {
    console.error('Error uploading video:', error);

    if (videoId || videoPath || thumbnailPath) {
      console.log('[Upload] Cleaning up after failed upload...');
      await VideoCleanupService.cleanupFailedUpload({
        videoId,
        videoPath,
        thumbnailPath,
      });
    }

    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to upload video' },
      { status: 500 },
    );
  }
}
