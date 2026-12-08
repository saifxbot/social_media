/* eslint-disable */
import { config } from 'dotenv';
// Load both .env and .env.local BEFORE any other imports
config({ path: '.env.local' });
config({ path: '.env' });

import { Worker, Job, UnrecoverableError } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { getRedisQueue } from '@/lib/redis/redisQueue';
import type { TranscodeVideoJob } from './jobs';
import { markVideoTranscodesFailed, truncateFailureReason } from '@/lib/media/persistTranscodeFailure';
import { runVideoPipeline, VideoPipelineCancelledError } from '@/lib/videoProcessor';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

// Create Prisma client here AFTER env vars are loaded
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

/** Admin cancel sets Video.status to FAILED while the job may still be active. */
async function isVideoCancelled(videoId: number): Promise<boolean> {
  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { status: true },
  });
  return video?.status === 'FAILED';
}

new Worker<TranscodeVideoJob>(
  'videoQueue',
  async (job: Job<TranscodeVideoJob>) => {
    const { videoId, originalFile } = job.data;

    console.log(`[VideoWorker] Starting transcode for video ${videoId}`);

    try {
      if (await isVideoCancelled(videoId)) {
        throw new UnrecoverableError(`Video ${videoId} was cancelled before processing started`);
      }

      // Get video record to check for existing thumbnail
      const video = await prisma.video.findUnique({
        where: { id: videoId },
        select: { thumbnail: true },
      });

      // Only claim PROCESSING if admin has not already cancelled (FAILED).
      const claimed = await prisma.video.updateMany({
        where: { id: videoId, status: { not: 'FAILED' } },
        data: { status: 'PROCESSING' },
      });
      if (claimed.count === 0) {
        throw new UnrecoverableError(`Video ${videoId} was cancelled before processing started`);
      }

      let lastCancelCheck = 0;
      let cancelledCache = false;
      const checkCancelled = async () => {
        if (cancelledCache) return true;
        const now = Date.now();
        // Throttle DB polls during ffmpeg progress callbacks.
        if (now - lastCancelCheck < 2000) return cancelledCache;
        lastCancelCheck = now;
        cancelledCache = await isVideoCancelled(videoId);
        return cancelledCache;
      };

      // Run the transcoding pipeline with existing thumbnail if available
      const result = await runVideoPipeline(
        originalFile,
        (quality, percent) => {
          console.log(`[VideoWorker] Video ${videoId} - ${quality}: ${percent.toFixed(1)}%`);
        },
        video?.thumbnail,
        checkCancelled,
      );

      console.log(`[VideoWorker] Transcode complete for video ${videoId}`, result);

      if (await isVideoCancelled(videoId)) {
        throw new UnrecoverableError(`Video ${videoId} was cancelled after transcode completed`);
      }

      // Create transcode records in database
      await prisma.videoTranscode.createMany({
        data: result.renditions.map((rendition) => ({
          videoId,
          quality: rendition.quality,
          filePath: rendition.remotePath,
          status: 'READY' as const,
          sizeBytes: null, // Could be added if needed
        })),
        skipDuplicates: true,
      });

      // Never overwrite an admin cancel with READY.
      const markedReady = await prisma.video.updateMany({
        where: { id: videoId, status: 'PROCESSING' },
        data: {
          status: 'READY',
          thumbnail: result.thumbnail.remotePath,
          // The pipeline already probes the uploaded file. Keep its duration so
          // watch depth and attention scores have a valid denominator.
          ...(Number.isFinite(result.metadata.duration) && result.metadata.duration > 0
            ? { duration: Math.ceil(result.metadata.duration) }
            : {}),
        },
      });
      if (markedReady.count === 0) {
        throw new UnrecoverableError(`Video ${videoId} was cancelled after transcode completed`);
      }

      const publishedVideo = await prisma.video.findUnique({
        where: { id: videoId },
        select: { uploaderId: true },
      });
      if (publishedVideo) {
        await recordUserActivation(publishedVideo.uploaderId, 'video_published', new Date(), prisma);
      }

      console.log(`[VideoWorker] Video ${videoId} marked as READY`);

      return {
        success: true,
        videoId,
        transcodes: {
          ...Object.fromEntries(result.renditions.map((r) => [r.label, r.remotePath])),
          thumbnail: result.thumbnail.remotePath,
        },
      };
    } catch (error) {
      const cancelled =
        error instanceof VideoPipelineCancelledError ||
        error instanceof UnrecoverableError ||
        (error instanceof Error && /cancell?ed/i.test(error.message));

      console.error(`[VideoWorker] Failed to transcode video ${videoId}:`, error);

      const reason = cancelled
        ? truncateFailureReason(error instanceof Error ? error.message : 'Cancelled by admin')
        : truncateFailureReason(error);

      await prisma.video.update({
        where: { id: videoId },
        data: { status: 'FAILED' },
      });
      await markVideoTranscodesFailed(prisma, videoId, reason);

      if (cancelled) {
        throw error instanceof UnrecoverableError
          ? error
          : new UnrecoverableError(error instanceof Error ? error.message : 'Cancelled by admin');
      }

      throw error;
    }
  },
  {
    connection: getRedisQueue(),
    concurrency: 2, // Process up to 2 videos concurrently
  },
);

console.log('Video queue worker started...');
