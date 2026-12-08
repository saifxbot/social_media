import { createHash } from 'crypto';
import { getRedisQueue } from './redis/redisQueue';

/**
 * AI Response Caching Configuration
 *
 * TTL (Time To Live) strategy based on action type:
 * - Deterministic tasks: Longer cache (1 hour)
 * - Creative tasks: Shorter cache (5-15 minutes)
 * - User expects variety: Very short or no cache
 */
export const CACHE_TTL = {
  // Deterministic tasks (high cache value)
  grammar: 3600, // 1 hour - grammar fixes are consistent
  summarize: 1800, // 30 minutes - summaries are stable
  keywords: 3600, // 1 hour - keyword extraction is deterministic

  // Semi-deterministic tasks (medium cache)
  improve: 1800, // 30 minutes - improvements fairly consistent
  hashtags: 1800, // 30 minutes - hashtag suggestions stable
  professional: 1800, // 30 minutes - formal rewrites consistent
  concise: 1800, // 30 minutes - brevity edits stable

  // Creative tasks (short cache)
  funnier: 900, // 15 minutes - humor has some variance
  emotional: 900, // 15 minutes - emotional tone varies
  engaging: 600, // 10 minutes - engagement hooks vary
  viral_hook: 300, // 5 minutes - viral content needs freshness

  // Generation tasks (minimal/no cache)
  generate: 300, // 5 minutes - users expect variety
  rewrite: 600, // 10 minutes - rewrites should vary
  completion: 300, // 5 minutes - completions should be fresh
} as const;

/**
 * Temperature thresholds for caching decisions
 * Only cache responses from low-temperature (deterministic) requests
 *
 * Threshold: 0.3
 * - Grammar (0.2): Cached ✓ (only 1 correct answer)
 * - Summarize (0.3): Cached ✓ (deterministic)
 * - Improve (0.5): NOT cached (user may want variety)
 * - Hashtags (0.4): NOT cached (variety desired)
 */
export const CACHEABLE_TEMPERATURE_THRESHOLD = 0.3;

/**
 * Generate cache key from prompt and parameters
 * Uses SHA256 hash to create consistent, unique keys
 */
export function generateCacheKey(prompt: string, temperature: number, maxTokens: number): string {
  const data = `${prompt}:${temperature}:${maxTokens}`;
  const hash = createHash('sha256').update(data).digest('hex');
  return `ai:cache:${hash}`;
}

/**
 * Check if a request should be cached based on temperature
 * Low temperature = deterministic = cacheable
 */
export function shouldCache(temperature: number): boolean {
  return temperature <= CACHEABLE_TEMPERATURE_THRESHOLD;
}

/**
 * Get TTL for a specific action type
 * Returns cache duration in seconds
 */
export function getCacheTTL(action?: string): number {
  if (!action) return 1800; // Default: 30 minutes

  const ttl = CACHE_TTL[action as keyof typeof CACHE_TTL];
  return ttl || 1800; // Default if action not found
}

/**
 * Retrieve cached AI response from Redis
 *
 * @param prompt - The prompt sent to AI
 * @param temperature - Temperature setting
 * @param maxTokens - Max tokens setting
 * @returns Cached response or null if not found
 */
export async function getCachedAIResponse(
  prompt: string,
  temperature: number,
  maxTokens: number,
): Promise<string | null> {
  // Don't even try to cache if temperature is too high
  if (!shouldCache(temperature)) {
    return null;
  }

  try {
    const redis = getRedisQueue();
    const key = generateCacheKey(prompt, temperature, maxTokens);
    const cached = await redis.get(key);

    if (cached) {
      console.log(`[AI Cache] HIT - ${key.substring(0, 20)}...`);

      // Track cache hit metric
      await redis.incr('metrics:ai:cache:hits');
      await redis.expire('metrics:ai:cache:hits', 86400); // 24h expiry
    } else {
      console.log(`[AI Cache] MISS - ${key.substring(0, 20)}...`);

      // Track cache miss metric
      await redis.incr('metrics:ai:cache:misses');
      await redis.expire('metrics:ai:cache:misses', 86400);
    }

    return cached;
  } catch (error) {
    console.error('[AI Cache] Error retrieving from cache:', error);
    // Fail silently - don't break the request if cache fails
    return null;
  }
}

/**
 * Store AI response in Redis cache
 *
 * @param prompt - The prompt sent to AI
 * @param temperature - Temperature setting
 * @param maxTokens - Max tokens setting
 * @param response - AI response to cache
 * @param action - Optional action type for TTL calculation
 */
export async function cacheAIResponse(
  prompt: string,
  temperature: number,
  maxTokens: number,
  response: string,
  action?: string,
): Promise<void> {
  // Don't cache high-temperature (creative) responses
  if (!shouldCache(temperature)) {
    console.log(`[AI Cache] SKIP - Temperature ${temperature} too high for caching`);
    return;
  }

  // Don't cache empty or very short responses
  if (!response || response.trim().length < 5) {
    console.log('[AI Cache] SKIP - Response too short to cache');
    return;
  }

  try {
    const redis = getRedisQueue();
    const key = generateCacheKey(prompt, temperature, maxTokens);
    const ttl = getCacheTTL(action);

    await redis.setex(key, ttl, response);

    console.log(`[AI Cache] STORED - ${key.substring(0, 20)}... (TTL: ${ttl}s)`);

    // Track cache storage metric
    await redis.incr('metrics:ai:cache:stores');
    await redis.expire('metrics:ai:cache:stores', 86400);
  } catch (error) {
    console.error('[AI Cache] Error storing in cache:', error);
    // Fail silently - don't break the request if cache fails
  }
}

/**
 * Get cache statistics
 * Useful for monitoring cache performance
 */
export async function getCacheStats(): Promise<{
  hits: number;
  misses: number;
  stores: number;
  hitRate: number;
}> {
  try {
    const redis = getRedisQueue();

    const [hits, misses, stores] = await Promise.all([
      redis.get('metrics:ai:cache:hits'),
      redis.get('metrics:ai:cache:misses'),
      redis.get('metrics:ai:cache:stores'),
    ]);

    const hitsNum = parseInt(hits || '0');
    const missesNum = parseInt(misses || '0');
    const storesNum = parseInt(stores || '0');

    const total = hitsNum + missesNum;
    const hitRate = total > 0 ? (hitsNum / total) * 100 : 0;

    return {
      hits: hitsNum,
      misses: missesNum,
      stores: storesNum,
      hitRate: Math.round(hitRate * 100) / 100, // 2 decimal places
    };
  } catch (error) {
    console.error('[AI Cache] Error getting cache stats:', error);
    return { hits: 0, misses: 0, stores: 0, hitRate: 0 };
  }
}

/**
 * Clear all cached AI responses
 * Use with caution - only for maintenance/debugging
 */
export async function clearAICache(): Promise<number> {
  try {
    const redis = getRedisQueue();
    const keys = await redis.keys('ai:cache:*');

    if (keys.length === 0) {
      console.log('[AI Cache] No cache entries to clear');
      return 0;
    }

    await redis.del(...keys);
    console.log(`[AI Cache] Cleared ${keys.length} cache entries`);

    return keys.length;
  } catch (error) {
    console.error('[AI Cache] Error clearing cache:', error);
    return 0;
  }
}

/**
 * Clear cache for a specific action type
 * Useful when updating prompts for a specific action
 */
export async function clearActionCache(action: string): Promise<number> {
  try {
    const redis = getRedisQueue();
    // This is a simplified version - in production you'd want to store
    // action metadata with each cache entry for precise targeting
    console.log(`[AI Cache] Clearing cache for action: ${action}`);

    // For now, just log - full implementation would require storing
    // action type in cache key or as metadata
    console.log('[AI Cache] Note: Selective action clearing requires enhanced cache keys');

    return 0;
  } catch (error) {
    console.error('[AI Cache] Error clearing action cache:', error);
    return 0;
  }
}

/**
 * Warm up cache with common requests
 * Can be called during deployment or startup
 */
export async function warmupCache(
  commonPrompts: Array<{ prompt: string; temperature: number; maxTokens: number }>,
): Promise<void> {
  console.log(`[AI Cache] Warming up cache with ${commonPrompts.length} common prompts`);

  // This would be implemented by actually calling the AI for these prompts
  // and storing the results. Left as a future enhancement.
  console.log('[AI Cache] Cache warmup not yet implemented');
}
