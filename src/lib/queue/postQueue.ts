import { Queue } from 'bullmq';
import { getRedisQueue } from '@/lib/redis/redisQueue';

let _postQueue: Queue | null = null;

function getPostQueue(): Queue {
  if (!_postQueue) {
    console.log('[PostQueue] Creating queue connection...');
    _postQueue = new Queue('postQueue', { connection: getRedisQueue() });
  }
  return _postQueue;
}

/**
 * Add a post to the indexing queue
 */
export async function queuePostForIndexing(postId: number): Promise<void> {
  console.log(`[PostQueue] Adding post ${postId} to queue...`);
  await getPostQueue().add(
    'index-post',
    { type: 'index', postId },
    {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100, // Keep last 100 completed jobs
      removeOnFail: 50, // Keep last 50 failed jobs
    },
  );
  console.log(`[PostQueue] Post ${postId} added to queue successfully`);
}

/**
 * Add a post deletion job to the queue
 */
export async function queuePostForDeletion(postId: number): Promise<void> {
  await getPostQueue().add(
    'delete-post',
    { type: 'delete', postId },
    {
      attempts: 3,
      backoff: {
        type: 'exponential',
        delay: 1000,
      },
      removeOnComplete: 100,
      removeOnFail: 50,
    },
  );
}

/**
 * Bulk queue multiple posts for indexing (useful for backfilling)
 */
export async function queuePostsForIndexing(postIds: number[]): Promise<void> {
  const jobs = postIds.map((postId) => ({
    name: 'index-post',
    data: { type: 'index' as const, postId },
    opts: {
      attempts: 3,
      backoff: {
        type: 'exponential' as const,
        delay: 1000,
      },
    },
  }));

  await getPostQueue().addBulk(jobs);
}
