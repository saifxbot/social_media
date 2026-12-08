import Redis from 'ioredis';

const url = process.env.REDIS_CACHE_URL || 'redis://127.0.0.1:6379';
export const redisCache = new Redis(url, {
  maxRetriesPerRequest: 1,
  enableOfflineQueue: false,
  connectTimeout: 1000,
});

redisCache.on('error', (err) => {
  // Suppress uncaught redis errors to fail open silently
});
