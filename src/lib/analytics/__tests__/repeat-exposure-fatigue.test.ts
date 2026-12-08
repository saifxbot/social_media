import { getRepeatExposureFatigueMetric, type FatigueBucket } from '../repeat-exposure-fatigue';
import { clearFeedPostExposures, getRecentFeedPostExposure, recordFeedPostExposure } from '../feed-post-exposure';

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { $queryRaw: jest.fn() },
}));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-10-28T12:00:00.000Z');
const start = new Date('2026-10-20T12:00:00.000Z');
const row = (
  object_type: 'video' | 'post',
  bucket: FatigueBucket['bucket'],
  exposure_count: number,
  values: Partial<
    Record<'qualified_count' | 'deep_count' | 'social_count' | 'like_count' | 'comment_count' | 'share_count', number>
  > = {},
) => ({
  object_type,
  bucket,
  exposure_count,
  qualified_count: values.qualified_count ?? 0,
  deep_count: values.deep_count ?? 0,
  social_count: values.social_count ?? 0,
  like_count: values.like_count ?? 0,
  comment_count: values.comment_count ?? 0,
  share_count: values.share_count ?? 0,
});

describe('feed post exposure attribution', () => {
  beforeEach(clearFeedPostExposures);

  test('uses the latest exposure for the correct user and post within ten minutes', () => {
    recordFeedPostExposure('user-1', 42, 'exposure-1', 1000);
    recordFeedPostExposure('user-1', 42, 'exposure-2', 2000);
    expect(getRecentFeedPostExposure('user-1', 42, 3000)).toBe('exposure-2');
    expect(getRecentFeedPostExposure('user-2', 42, 3000)).toBeNull();
    expect(getRecentFeedPostExposure('user-1', 43, 3000)).toBeNull();
    expect(getRecentFeedPostExposure('user-1', 42, 602001)).toBeNull();
  });
});

describe('Repeat-Exposure Fatigue', () => {
  test('calculates three separate first-versus-fourth+ gaps and all four buckets', async () => {
    const runQuery = jest
      .fn()
      .mockResolvedValue([
        row('video', 'first', 10, { qualified_count: 8, deep_count: 6 }),
        row('video', 'second', 8, { qualified_count: 5, deep_count: 3 }),
        row('video', 'third', 6, { qualified_count: 3, deep_count: 2 }),
        row('video', 'four_plus', 4, { qualified_count: 2, deep_count: 1 }),
        row('post', 'first', 10, { social_count: 6, like_count: 4, comment_count: 2, share_count: 1 }),
        row('post', 'second', 8, { social_count: 3, like_count: 2, comment_count: 1 }),
        row('post', 'third', 6, { social_count: 2, like_count: 1, share_count: 1 }),
        row('post', 'four_plus', 4, { social_count: 1, like_count: 1 }),
      ]);
    const metric = await getRepeatExposureFatigueMetric(now, {
      readTrackingStart: async () => start,
      runQuery,
    });
    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      outcomeMinutes: 10,
      qualifiedViewFatiguePp: 30,
      deepWatchFatiguePp: 35,
      socialEngagementFatiguePp: 35,
    });
    expect(metric.videoBuckets.map((bucket) => bucket.exposures)).toEqual([10, 8, 6, 4]);
    expect(metric.postBuckets[0]).toMatchObject({ likes: 4, comments: 2, shareInitiations: 1 });
    const [sql, params] = runQuery.mock.calls[0];
    expect(sql).toContain("event_name = 'ContentExposed'");
    expect(sql).toContain("event_name = 'QualifiedWatchTime'");
    expect(sql).toContain("'LikeAdded', 'CommentSubmitted', 'ShareInitiated'");
    expect(sql).toContain('ordered.exposure_id = outcomes.exposure_id');
    expect(sql).toContain('PARTITION BY user_id, object_type, content_id');
    expect(params.window_end).toBe('2026-10-28 11:50:00.000');
  });

  test('keeps an empty measured cohort distinct from unarmed or collecting', async () => {
    const runQuery = jest.fn().mockResolvedValue([]);
    expect(await getRepeatExposureFatigueMetric(now, { readTrackingStart: async () => null, runQuery })).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(
      await getRepeatExposureFatigueMetric(now, {
        readTrackingStart: async () => new Date('2026-10-28T11:55:00Z'),
        runQuery,
      }),
    ).toMatchObject({ available: false, status: 'collecting' });
    expect(await getRepeatExposureFatigueMetric(now, { readTrackingStart: async () => start, runQuery })).toMatchObject(
      { available: true, status: 'ready', qualifiedViewFatiguePp: null },
    );
  });

  test('rejects malformed or impossible counts', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const invalid = [
      row('video', 'first', 1, { qualified_count: 2 }),
      row('post', 'first', 1, { social_count: 1, like_count: 1, comment_count: 1 }),
    ];
    expect(
      await getRepeatExposureFatigueMetric(now, {
        readTrackingStart: async () => start,
        runQuery: async () => invalid,
      }),
    ).toMatchObject({ available: false, status: 'unavailable' });
    error.mockRestore();
  });
});
