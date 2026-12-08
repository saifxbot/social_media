jest.mock('@/lib/redis/redisCache', () => ({ redisCache: { set: jest.fn(), del: jest.fn(), mget: jest.fn() } }));

import { redisCache } from '@/lib/redis/redisCache';
import {
  isSessionRevoked,
  setSessionsRevokedAt,
  syncSanctionCache,
  tokenIssuedAt,
} from '@/lib/moderation/sanctionCache';

const redis = redisCache as any;

beforeEach(() => jest.clearAllMocks());

describe('syncSanctionCache', () => {
  it('a ban signs the user out with no expiry', async () => {
    await syncSanctionCache('u', 'BANNED');
    expect(redis.set).toHaveBeenCalledWith('sanction:user:u', 'BANNED');
  });

  it('a suspension expires when the suspension ends', async () => {
    await syncSanctionCache('u', 'SUSPENDED', new Date(Date.now() + 3600_000));
    const [key, value, ex, ttl] = redis.set.mock.calls[0];
    expect([key, value, ex]).toEqual(['sanction:user:u', 'SUSPENDED', 'EX']);
    expect(ttl).toBeGreaterThan(3590);
    expect(ttl).toBeLessThanOrEqual(3600);
  });

  it('an open-ended suspension has no expiry', async () => {
    await syncSanctionCache('u', 'SUSPENDED', null);
    expect(redis.set).toHaveBeenCalledWith('sanction:user:u', 'SUSPENDED');
  });

  it('an already-expired suspension clears instead of locking the user out forever', async () => {
    await syncSanctionCache('u', 'SUSPENDED', new Date(Date.now() - 1000));
    expect(redis.set).not.toHaveBeenCalled();
    expect(redis.del).toHaveBeenCalledWith('sanction:user:u');
  });

  it('any other status lifts it', async () => {
    for (const status of ['ACTIVE', 'WARNED']) await syncSanctionCache('u', status);
    expect(redis.del).toHaveBeenCalledTimes(2);
  });

  it('never throws when Redis is down', async () => {
    redis.set.mockRejectedValue(new Error('down'));
    await expect(syncSanctionCache('u', 'BANNED')).resolves.toBeUndefined();
    await expect(setSessionsRevokedAt('u')).resolves.toBeUndefined();
  });
});

describe('isSessionRevoked', () => {
  it('is revoked while the user is banned/suspended', async () => {
    redis.mget.mockResolvedValue(['BANNED', null]);
    expect(await isSessionRevoked('u', Date.now())).toBe(true);
  });

  it('revokes tokens issued before an admin revoke, not after', async () => {
    redis.mget.mockResolvedValue([null, '1000']);
    expect(await isSessionRevoked('u', 999)).toBe(true);
    expect(await isSessionRevoked('u', 1001)).toBe(false);
  });

  it('is not revoked with nothing cached', async () => {
    redis.mget.mockResolvedValue([null, null]);
    expect(await isSessionRevoked('u', 0)).toBe(false);
  });

  it('fails open when Redis is down', async () => {
    redis.mget.mockRejectedValue(new Error('down'));
    expect(await isSessionRevoked('u', 0)).toBe(false);
  });
});

describe('tokenIssuedAt', () => {
  it('prefers the login time, then iat, then 0', () => {
    expect(tokenIssuedAt({ loginAt: 5000, iat: 1 })).toBe(5000);
    expect(tokenIssuedAt({ iat: 7 })).toBe(7000);
    expect(tokenIssuedAt(null)).toBe(0);
  });
});
