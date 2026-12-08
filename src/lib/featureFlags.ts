// No 'server-only' guard: it throws under the Pages Router, and this module is used by
// src/pages/api/messages and the socket server (src/lib/websocket.ts via src/pages/api/socket).
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { redisCache } from '@/lib/redis/redisCache';
import {
  ALL_FEATURE_FLAG_KEYS,
  FEATURE_FLAG_DEFAULTS,
  type FeatureFlagKey,
  type FeatureFlagState,
} from '@/lib/featureFlagKeys';

const CACHE_PREFIX = 'feature-flag:';
const CACHE_TTL_SECONDS = 30;

/**
 * Reads feature flags from the admin panel's FeatureFlag table (checklist item 4).
 * Cached in Redis for CACHE_TTL_SECONDS so hot paths don't hit Postgres per request;
 * an admin toggle clears the cache (invalidateFeatureFlagCache) so it applies at once.
 * A missing row, or a DB/Redis failure, falls back to FEATURE_FLAG_DEFAULTS (enabled),
 * so an outage never switches features off.
 */
export async function getFeatureFlags(keys: FeatureFlagKey[] = ALL_FEATURE_FLAG_KEYS): Promise<FeatureFlagState> {
  const state = Object.fromEntries(
    ALL_FEATURE_FLAG_KEYS.map((k) => [k, FEATURE_FLAG_DEFAULTS[k].isEnabled]),
  ) as FeatureFlagState;
  let missing: FeatureFlagKey[] = keys;

  try {
    const cached = await redisCache.mget(...keys.map((k) => `${CACHE_PREFIX}${k}`));
    missing = [];
    keys.forEach((key, i) => {
      if (cached[i] === null) missing.push(key);
      else state[key] = cached[i] === '1';
    });
  } catch {
    // Redis unavailable — read everything from Postgres.
  }

  if (missing.length === 0) return state;

  try {
    const rows = await prisma.featureFlag.findMany({
      where: { key: { in: missing } },
      select: { key: true, isEnabled: true },
    });
    const byKey = new Map(rows.map((r) => [r.key, r.isEnabled]));
    for (const key of missing) {
      state[key] = byKey.get(key) ?? FEATURE_FLAG_DEFAULTS[key].isEnabled;
      try {
        await redisCache.set(`${CACHE_PREFIX}${key}`, state[key] ? '1' : '0', 'EX', CACHE_TTL_SECONDS);
      } catch {
        // Best-effort cache write.
      }
    }
  } catch {
    // Postgres unavailable — keep the defaults for the missing keys.
  }

  return state;
}

export async function isFeatureEnabled(key: FeatureFlagKey): Promise<boolean> {
  return (await getFeatureFlags([key]))[key];
}

/** App Router helper: a 403 response if the feature is switched off, otherwise null. */
export async function rejectIfFeatureDisabled(key: FeatureFlagKey): Promise<NextResponse | null> {
  if (await isFeatureEnabled(key)) return null;
  return NextResponse.json(featureDisabledBody(key), { status: 403 });
}

/** Error body for a request to a switched-off feature (shared by App/Pages Router and sockets). */
export function featureDisabledBody(key: FeatureFlagKey) {
  return { error: 'This feature is currently unavailable.', code: 'FEATURE_DISABLED', feature: key };
}

/** Called after an admin edits a flag so the change applies immediately, not after the TTL. */
export async function invalidateFeatureFlagCache(key: string): Promise<void> {
  try {
    await redisCache.del(`${CACHE_PREFIX}${key}`);
  } catch {
    // Redis unavailable — nothing cached to clear.
  }
}
