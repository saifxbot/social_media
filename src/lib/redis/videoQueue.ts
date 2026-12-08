import { Queue } from 'bullmq';
import { getRedisQueue } from './redisQueue';
import type { TranscodeVideoJob } from '../../../workers/jobs';

let videoQueue: Queue<TranscodeVideoJob> | null = null;

export function getVideoQueue(): Queue<TranscodeVideoJob> {
  if (!videoQueue) {
    videoQueue = new Queue<TranscodeVideoJob>('videoQueue', {
      connection: getRedisQueue(),
    });
  }
  return videoQueue;
}

/** Stable BullMQ job id so retry/cancel can target the same video. */
export function videoTranscodeJobId(videoId: number): string {
  return `transcode-video-${videoId}`;
}

export async function queueVideoTranscode(videoId: number, originalFile: string) {
  const queue = getVideoQueue();
  const jobId = videoTranscodeJobId(videoId);

  // Replace any prior queued job for this video (retry / re-upload).
  const existing = await queue.getJob(jobId);
  if (existing) {
    try {
      await existing.remove();
    } catch (err) {
      console.warn(`[VideoQueue] Could not remove existing job ${jobId} before requeue:`, err);
    }
  }

  await queue.add(
    'transcode',
    {
      type: 'transcode',
      videoId,
      originalFile,
    },
    { jobId },
  );
  console.log(`[VideoQueue] Queued video ${videoId} for transcoding (${jobId})`);
}

/**
 * Cancel queued/active BullMQ transcode jobs for a video.
 * Updates nothing in Postgres — caller updates VideoTranscode / Video rows.
 * @returns number of jobs removed or moved to failed
 */
export async function cancelVideoTranscodeJobs(videoId: number): Promise<number> {
  const queue = getVideoQueue();
  let cancelled = 0;

  const tryCancel = async (job: Awaited<ReturnType<typeof queue.getJob>>) => {
    if (!job) return;
    const state = await job.getState();
    if (state === 'completed' || state === 'failed') return;

    try {
      if (state === 'active') {
        // Active jobs are locked by the worker; moveToFailed releases the lock path.
        await job.moveToFailed(new Error('Cancelled by admin'), 'admin-cancel', true);
      } else {
        await job.remove();
      }
      cancelled += 1;
    } catch (err) {
      console.warn(`[VideoQueue] Failed to cancel job ${job.id} (state=${state}):`, err);
    }
  };

  // Prefer deterministic id (jobs enqueued after this change).
  await tryCancel(await queue.getJob(videoTranscodeJobId(videoId)));

  // Also cancel legacy jobs that were added without a custom jobId.
  const legacy = await queue.getJobs(['waiting', 'delayed', 'paused', 'active']);
  for (const job of legacy) {
    if (!job?.data || job.data.videoId !== videoId) continue;
    if (job.id === videoTranscodeJobId(videoId)) continue;
    await tryCancel(job);
  }

  console.log(`[VideoQueue] Cancelled ${cancelled} job(s) for video ${videoId}`);
  return cancelled;
}
