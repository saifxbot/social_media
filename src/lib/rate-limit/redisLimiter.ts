import prisma from '@/lib/prisma/prisma';
import { RateLimitAction } from '@prisma/client';
import { getRedisQueue } from '../redis/redisQueue';

type RateLimitInput = {
  action: RateLimitAction;
  userId?: string;
  ipHash?: string;
};

export async function checkRateLimit({ action, userId, ipHash }: RateLimitInput) {
  const redis = getRedisQueue();
  const rule = await prisma.rateLimitRule.findUnique({
    where: { action },
  });

  if (!rule) return { allowed: true };

  const actor = userId ? `user:${userId}` : ipHash ? `ip:${ipHash}` : 'anonymous';

  const key = `rate:${action}:${actor}`;

  /**
   * Atomic increment + TTL
   */
  const count = await redis.incr(key);

  if (count === 1) {
    await redis.expire(key, rule.windowSec);
  }

  if (count > rule.limit) {
    const ttl = await redis.ttl(key);
    return {
      allowed: false,
      retryAfter: ttl,
    };
  }

  return { allowed: true };
}
