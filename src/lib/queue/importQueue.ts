import { Queue } from 'bullmq';
import { getRedisQueue } from '@/lib/redis/redisQueue';

export const importQueue = new Queue('import-videos', {
  connection: getRedisQueue(),
});
