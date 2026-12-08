jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { featureFlag: { findMany: jest.fn() } },
}));
jest.mock('@/lib/redis/redisCache', () => ({
  redisCache: { mget: jest.fn(), set: jest.fn(), del: jest.fn() },
}));

import prisma from '@/lib/prisma/prisma';
import { redisCache } from '@/lib/redis/redisCache';
import {
  getFeatureFlags,
  invalidateFeatureFlagCache,
  isFeatureEnabled,
  rejectIfFeatureDisabled,
} from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';

const findMany = (prisma as any).featureFlag.findMany as jest.Mock;
const redis = redisCache as any;

beforeEach(() => {
  jest.clearAllMocks();
  redis.mget.mockImplementation(async (...keys: string[]) => keys.map(() => null));
  redis.set.mockResolvedValue('OK');
  findMany.mockResolvedValue([]);
});

describe('feature flags', () => {
  it('treats a flag with no row as enabled', async () => {
    expect(await isFeatureEnabled(FeatureFlagKey.COMMENTS_ENABLED)).toBe(true);
  });

  it('reads a switched-off flag from the database and caches it', async () => {
    findMany.mockResolvedValue([{ key: 'COMMENTS_ENABLED', isEnabled: false }]);
    expect(await isFeatureEnabled(FeatureFlagKey.COMMENTS_ENABLED)).toBe(false);
    expect(redis.set).toHaveBeenCalledWith('feature-flag:COMMENTS_ENABLED', '0', 'EX', 30);
  });

  it('serves a cached value without touching the database', async () => {
    redis.mget.mockResolvedValue(['0']);
    expect(await isFeatureEnabled(FeatureFlagKey.LIVE_STREAMING_ENABLED)).toBe(false);
    expect(findMany).not.toHaveBeenCalled();
  });

  it('falls back to the database when Redis is down', async () => {
    redis.mget.mockRejectedValue(new Error('down'));
    findMany.mockResolvedValue([{ key: 'SHORT_VIDEOS_ENABLED', isEnabled: false }]);
    expect(await isFeatureEnabled(FeatureFlagKey.SHORT_VIDEOS_ENABLED)).toBe(false);
  });

  it('never switches a feature off because the database is down', async () => {
    findMany.mockRejectedValue(new Error('down'));
    expect(await isFeatureEnabled(FeatureFlagKey.PRIVATE_MESSAGES_ENABLED)).toBe(true);
  });

  it('returns every flag at once', async () => {
    findMany.mockResolvedValue([{ key: 'PRIVATE_MESSAGES_ENABLED', isEnabled: false }]);
    expect(await getFeatureFlags()).toEqual({
      COMMENTS_ENABLED: true,
      SHORT_VIDEOS_ENABLED: true,
      PRIVATE_MESSAGES_ENABLED: false,
      LIVE_STREAMING_ENABLED: true,
    });
  });

  it('rejectIfFeatureDisabled returns a 403 only when switched off', async () => {
    expect(await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED)).toBeNull();
    findMany.mockResolvedValue([{ key: 'COMMENTS_ENABLED', isEnabled: false }]);
    const res = await rejectIfFeatureDisabled(FeatureFlagKey.COMMENTS_ENABLED);
    expect(res?.status).toBe(403);
    expect(await res?.json()).toMatchObject({ code: 'FEATURE_DISABLED', feature: 'COMMENTS_ENABLED' });
  });

  it('invalidates the cache for one flag', async () => {
    await invalidateFeatureFlagCache('COMMENTS_ENABLED');
    expect(redis.del).toHaveBeenCalledWith('feature-flag:COMMENTS_ENABLED');
  });
});
