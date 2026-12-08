import { config } from 'dotenv';
// Load both .env and .env.local BEFORE any other imports
config({ path: '.env.local' });
config({ path: '.env' });

import { Worker, Job } from 'bullmq';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';
import { getRedisQueue } from '@/lib/redis/redisQueue';
import { indexPost, deletePostFromIndex, initializePostsCollection } from '@/lib/qdrant';
import type { IndexPostJob, UpdatePostJob, DeletePostJob } from '../workers/jobs';

// Create Prisma client here AFTER env vars are loaded
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// Define the union type for jobs
type PostQueueJob = IndexPostJob | UpdatePostJob | DeletePostJob;

/**
 * Determine if an error is permanent (won't be fixed by retrying)
 */
function isPermanentError(error: any): boolean {
  const message = error?.message || String(error);

  return (
    (message.includes('Post') && message.includes('not found')) || // Post deleted
    message.includes('Empty text') || // No content to embed
    message.includes('Invalid content') || // Malformed data
    message.includes('Content too short') || // Below minimum length
    (message.includes('embeddingId') && message.includes('Invalid')) // Bad embedding format
  );
}

/**
 * Mark a post as unindexable after permanent failure
 */
async function markPostAsUnindexable(postId: number, reason: string): Promise<void> {
  try {
    await prisma.post.update({
      where: { id: postId },
      data: {
        embeddingId: `FAILED:${reason}`, // Mark as failed with reason
      },
    });
    console.log(`Post ${postId} marked as unindexable: ${reason}`);
  } catch (error) {
    console.error(`Failed to mark post ${postId} as unindexable:`, error);
  }
}

/**
 * Log failed job to dead letter queue (Redis for monitoring)
 */
async function logToDeadLetterQueue(job: Job<PostQueueJob>, error: any): Promise<void> {
  try {
    const redis = getRedisQueue();
    const failedJob = {
      jobId: job.id,
      jobData: job.data,
      attempts: job.attemptsMade,
      error: error?.message || String(error),
      timestamp: new Date().toISOString(),
      stackTrace: error?.stack || 'No stack trace',
    };

    // Store in Redis sorted set (sorted by timestamp)
    const key = 'postQueue:failed';
    await redis.zadd(key, Date.now(), JSON.stringify(failedJob));

    // Keep only last 1000 failed jobs
    await redis.zremrangebyrank(key, 0, -1001);

    console.log(`Job ${job.id} added to dead letter queue`);
  } catch (error) {
    console.error('Failed to log to dead letter queue:', error);
  }
}

// Initialize Qdrant collection on startup
initializePostsCollection()
  .then(() => console.log('Qdrant posts collection ready'))
  .catch((err) => console.error('Failed to initialize Qdrant:', err));

new Worker<PostQueueJob>(
  'postQueue',
  async (job: Job<PostQueueJob>) => {
    const { type, postId } = job.data;
    const attemptNumber = job.attemptsMade + 1;

    console.log(`Processing job ${job.id} (attempt ${attemptNumber}): ${type} post ${postId}`);

    try {
      if (type === 'delete') {
        // Remove post from Qdrant index
        await deletePostFromIndex(postId);
        console.log(`Post ${postId} deleted from index successfully.`);
        return { success: true, action: 'deleted' };
      } else if (type === 'index' || type === 'update') {
        // index the post
        // 1. Fetch the post from database
        const post = await prisma.post.findUnique({
          where: { id: postId },
          select: {
            id: true,
            content: true,
            userId: true,
            createdAt: true,
          },
        });

        if (!post) {
          const error = new Error(`Post ${postId} not found`);
          // Permanent error - post was deleted
          await markPostAsUnindexable(postId, 'not_found');
          await logToDeadLetterQueue(job, error);
          return { success: false, action: 'failed', reason: 'post_not_found' };
        }

        // 2. Skip posts without content
        if (!post.content || post.content.trim().length === 0) {
          console.log(`Post ${postId} has no content, skipping indexing.`);
          await markPostAsUnindexable(postId, 'no_content');
          return { success: true, action: 'skipped', reason: 'no_content' };
        }

        // 3. Index post in Qdrant (embedding + keywords + tags)
        const embeddingId = await indexPost(post);

        // 4. Update post with embedding reference (optional)
        await prisma.post.update({
          where: { id: postId },
          data: { embeddingId },
        });

        console.log(`Post ${postId} indexed successfully with embeddingId: ${embeddingId}`);
        return { success: true, action: 'indexed', embeddingId };
      } else {
        throw new Error(`Unknown job type: ${type}`);
      }
    } catch (error) {
      console.error(`Job ${job.id} failed (attempt ${attemptNumber}):`, error);

      // Check if this is a permanent error
      if (isPermanentError(error)) {
        const reason = (error as Error)?.message || 'permanent_error';
        console.error(`Permanent failure for post ${postId}, giving up: ${reason}`);
        await markPostAsUnindexable(postId, reason.substring(0, 50));
        await logToDeadLetterQueue(job, error);

        // Return success to prevent retries (job is handled)
        return { success: false, action: 'failed', reason: 'permanent_error' };
      }

      // Transient error - log and rethrow to trigger retry
      console.log(`Transient error for post ${postId}, will retry...`);
      throw error;
    }
  },
  {
    connection: getRedisQueue(),
    concurrency: 5, // Process up to 5 jobs concurrently

    // Retry configuration with custom backoff strategy
    settings: {
      backoffStrategy: (attemptsMade: number) => {
        // Exponential backoff: 5s, 10s, 20s (capped at 30s)
        return Math.min(5000 * Math.pow(2, attemptsMade), 30000);
      },
    },

    // Default job options for retry behavior
    limiter: {
      max: 5, // Max 5 jobs per second
      duration: 1000,
    },

    // Job-specific retry and cleanup settings
    // Note: These are defaults that can be overridden per job
    autorun: true,
    removeOnComplete: {
      age: 3600, // Remove completed jobs after 1 hour
      count: 1000, // Keep last 1000 completed jobs
    },
    removeOnFail: {
      age: 86400, // Remove failed jobs after 24 hours
      count: 100, // Keep last 100 failed jobs
    },
  },
);

console.log('Post queue worker started...');
