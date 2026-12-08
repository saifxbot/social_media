// No 'server-only' guard: used by middleware (Node runtime), the Pages Router API and the
// socket server as well as App Router code.
import { redisCache } from '@/lib/redis/redisCache';

/**
 * Fast (Redis) mirror of "this user's sessions are no longer valid", checked on every
 * request so an admin ban, suspension or session revoke signs the user out immediately
 * instead of when their JWT naturally expires (checklist item 7). Sessions are JWTs
 * (src/auth.ts), so deleting Session rows alone logs nobody out.
 *
 * Postgres stays the source of truth: every write here is best-effort and every read fails
 * open on a Redis error, because content writes re-check moderationStatus in the DB
 * anyway (enforcement.service.ts, checklist item 1).
 */
const SANCTION_PREFIX = 'sanction:user:';
const REVOKED_PREFIX = 'session-revoked:user:';
// Auth.js's default JWT maxAge: any token issued before a revocation has expired by then.
const REVOKED_TTL_SECONDS = 30 * 24 * 60 * 60;

/**
 * Mirrors a user's moderation status into the cache: banned, or suspended (until the
 * suspension ends, or open-ended), signs every session out; any other status clears it.
 */
export async function syncSanctionCache(
  userId: string,
  moderationStatus: string,
  suspendedUntil?: Date | string | null,
): Promise<void> {
  const key = `${SANCTION_PREFIX}${userId}`;
  try {
    if (moderationStatus === 'BANNED') {
      await redisCache.set(key, 'BANNED');
      return;
    }
    if (moderationStatus === 'SUSPENDED') {
      if (!suspendedUntil) {
        await redisCache.set(key, 'SUSPENDED');
        return;
      }
      const ttlSeconds = Math.floor((new Date(suspendedUntil).getTime() - Date.now()) / 1000);
      // Already over: storing it without a TTL would lock the user out forever.
      if (ttlSeconds > 0) await redisCache.set(key, 'SUSPENDED', 'EX', ttlSeconds);
      else await redisCache.del(key);
      return;
    }
    await redisCache.del(key);
  } catch {
    // Redis unavailable — the DB-backed checks still gate every write.
  }
}

/** Signs out every session the user started before `at` (they can sign in again). */
export async function setSessionsRevokedAt(userId: string, at: Date = new Date()): Promise<void> {
  try {
    await redisCache.set(`${REVOKED_PREFIX}${userId}`, String(at.getTime()), 'EX', REVOKED_TTL_SECONDS);
  } catch {
    // Redis unavailable — fail open, as above.
  }
}

/** When a decoded session token was issued: the login time stamped in src/auth.ts, else `iat`. */
export function tokenIssuedAt(token: { loginAt?: unknown; iat?: unknown } | null | undefined): number {
  if (typeof token?.loginAt === 'number') return token.loginAt;
  if (typeof token?.iat === 'number') return token.iat * 1000;
  return 0;
}

/**
 * Whether a session token for `userId`, issued at `issuedAt` (ms), must be treated as
 * signed out: the user is banned/suspended, or an admin revoked their sessions after it
 * was issued. One Redis round trip; false on any Redis error.
 */
export async function isSessionRevoked(userId: string, issuedAt: number): Promise<boolean> {
  try {
    const [sanction, revokedAt] = await redisCache.mget(`${SANCTION_PREFIX}${userId}`, `${REVOKED_PREFIX}${userId}`);
    if (sanction) return true;
    return revokedAt !== null && Number.isFinite(Number(revokedAt)) && issuedAt < Number(revokedAt);
  } catch {
    return false;
  }
}
