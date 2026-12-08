import Redis from 'ioredis';

let _redisQueue: Redis | null = null;

export function getRedisQueue(): Redis {
  if (!_redisQueue) {
    const url = process.env.REDIS_QUEUE_URL || 'redis://localhost:6379';
    console.log('Connecting to Redis Queue at:', url);
    _redisQueue = new Redis(url, {
      maxRetriesPerRequest: null, // Required by BullMQ
    });
  }
  return _redisQueue;
}
