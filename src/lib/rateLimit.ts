import 'server-only';
import { NextResponse } from 'next/server';
import { getRedisQueue } from './redis/redisQueue';

/**
 * Rate limit configuration for different AI actions
 * Format: { requests: number, windowSeconds: number }
 */
export const RATE_LIMITS = {
  // AI text assistance (improve, grammar, etc.)
  'ai-assist': { requests: 10, windowSeconds: 60 }, // 10 per minute

  // AI post generation (more expensive)
  'post-generate': { requests: 5, windowSeconds: 60 }, // 5 per minute

  // AI thought transformation
  'ai-transform-thought': { requests: 10, windowSeconds: 60 }, // 10 per minute

  // AI completion/autocomplete
  'ai-completion': { requests: 15, windowSeconds: 60 }, // 15 per minute

  // Semantic search (embedding generation)
  'semantic-search': { requests: 20, windowSeconds: 60 }, // 20 per minute

  // Global limit across all AI actions
  'ai-global': { requests: 30, windowSeconds: 60 }, // 30 total AI requests per minute
} as const;

export type RateLimitAction = keyof typeof RATE_LIMITS;

/**
 * Rate limit result
 */
export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  limit: number;
  resetAt: Date;
}

/**
 * Check if user has exceeded rate limit for a specific action
 * Uses Redis with sliding window algorithm
 *
 * @param userId - User ID to check
 * @param action - Action type (e.g., 'ai-assist', 'post-generate')
 * @returns Rate limit result with allowed status and metadata
 */
export async function checkRateLimit(userId: string, action: RateLimitAction): Promise<RateLimitResult> {
  const redis = getRedisQueue();
  const config = RATE_LIMITS[action];
  const key = `ratelimit:${userId}:${action}`;
  const now = Date.now();
  const windowStart = now - config.windowSeconds * 1000;

  try {
    // Remove old requests outside the window
    await redis.zremrangebyscore(key, 0, windowStart);

    // Count requests in current window
    const requestCount = await redis.zcard(key);

    // Check if limit exceeded
    if (requestCount >= config.requests) {
      // Get oldest request to calculate reset time
      const oldestRequest = await redis.zrange(key, 0, 0, 'WITHSCORES');
      const resetTime =
        oldestRequest.length > 0
          ? parseInt(oldestRequest[1]) + config.windowSeconds * 1000
          : now + config.windowSeconds * 1000;

      return {
        allowed: false,
        remaining: 0,
        limit: config.requests,
        resetAt: new Date(resetTime),
      };
    }

    // Add current request
    await redis.zadd(key, now, `${now}-${Math.random()}`);

    // Set expiry on key (cleanup)
    await redis.expire(key, config.windowSeconds * 2);

    return {
      allowed: true,
      remaining: config.requests - requestCount - 1,
      limit: config.requests,
      resetAt: new Date(now + config.windowSeconds * 1000),
    };
  } catch (error) {
    console.error('Rate limit check failed:', error);

    // Fail open: allow request if Redis is down
    // This prevents rate limiting from breaking the app
    return {
      allowed: true,
      remaining: config.requests,
      limit: config.requests,
      resetAt: new Date(now + config.windowSeconds * 1000),
    };
  }
}

/**
 * Check multiple rate limits at once (both specific action and global)
 * Request is only allowed if BOTH limits are satisfied
 *
 * @param userId - User ID to check
 * @param action - Action type
 * @returns Combined rate limit result (most restrictive)
 */
export async function checkMultipleRateLimits(userId: string, action: RateLimitAction): Promise<RateLimitResult> {
  // Check both specific action limit and global AI limit
  const [actionLimit, globalLimit] = await Promise.all([
    checkRateLimit(userId, action),
    checkRateLimit(userId, 'ai-global'),
  ]);

  // Return most restrictive result
  if (!actionLimit.allowed) {
    return actionLimit;
  }

  if (!globalLimit.allowed) {
    return {
      ...globalLimit,
      // Provide helpful message about global limit
    };
  }

  return actionLimit;
}

/**
 * Create a rate limit error response with proper headers
 *
 * @param result - Rate limit result
 * @param action - Action that was rate limited
 * @returns NextResponse with 429 status and rate limit headers
 */
export function createRateLimitResponse(result: RateLimitResult, action: RateLimitAction): NextResponse {
  const resetInSeconds = Math.ceil((result.resetAt.getTime() - Date.now()) / 1000);

  return NextResponse.json(
    {
      error: 'Rate limit exceeded',
      message: `Too many ${action} requests. Please try again in ${resetInSeconds} seconds.`,
      details: {
        limit: result.limit,
        remaining: result.remaining,
        resetAt: result.resetAt.toISOString(),
        resetInSeconds,
      },
    },
    {
      status: 429,
      headers: {
        'X-RateLimit-Limit': result.limit.toString(),
        'X-RateLimit-Remaining': result.remaining.toString(),
        'X-RateLimit-Reset': result.resetAt.toISOString(),
        'Retry-After': resetInSeconds.toString(),
      },
    },
  );
}

/**
 * Convenience function to check rate limit and return error response if exceeded
 * Use this in API routes to simplify rate limiting logic
 *
 * @param userId - User ID to check
 * @param action - Action type
 * @returns NextResponse if rate limited, null if allowed
 *
 * @example
 * const rateLimitError = await checkAndHandleRateLimit(user.id, 'ai-assist');
 * if (rateLimitError) return rateLimitError;
 */
export async function checkAndHandleRateLimit(userId: string, action: RateLimitAction): Promise<NextResponse | null> {
  const result = await checkMultipleRateLimits(userId, action);

  if (!result.allowed) {
    console.warn(`Rate limit exceeded for user ${userId} on action ${action}`);
    return createRateLimitResponse(result, action);
  }

  return null;
}

/**
 * Get current rate limit status without incrementing
 * Useful for showing users their remaining quota
 *
 * @param userId - User ID to check
 * @param action - Action type
 * @returns Current rate limit status
 */
export async function getRateLimitStatus(userId: string, action: RateLimitAction): Promise<RateLimitResult> {
  const redis = getRedisQueue();
  const config = RATE_LIMITS[action];
  const key = `ratelimit:${userId}:${action}`;
  const now = Date.now();
  const windowStart = now - config.windowSeconds * 1000;

  try {
    // Remove old requests
    await redis.zremrangebyscore(key, 0, windowStart);

    // Count current requests
    const requestCount = await redis.zcard(key);
    const remaining = Math.max(0, config.requests - requestCount);

    // Get reset time
    const oldestRequest = await redis.zrange(key, 0, 0, 'WITHSCORES');
    const resetTime =
      oldestRequest.length > 0
        ? parseInt(oldestRequest[1]) + config.windowSeconds * 1000
        : now + config.windowSeconds * 1000;

    return {
      allowed: remaining > 0,
      remaining,
      limit: config.requests,
      resetAt: new Date(resetTime),
    };
  } catch (error) {
    console.error('Failed to get rate limit status:', error);
    return {
      allowed: true,
      remaining: config.requests,
      limit: config.requests,
      resetAt: new Date(now + config.windowSeconds * 1000),
    };
  }
}
