import { Queue } from 'bullmq';
import { getRedisQueue } from '../redis/redisQueue';

const redisQueue = getRedisQueue();

export const postQueue = new Queue('postQueue', {
  connection: redisQueue,
  defaultJobOptions: {
    removeOnComplete: true,
    attempts: 3,
  },
});
