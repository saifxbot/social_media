import {
  VIDEO_CATEGORIES,
  getRecommendationNoveltyDiversityMetric,
  recordHomeFeedVideoBatch,
  summarizeFeedVideoBatch,
} from '../recommendation-novelty-diversity';
import prisma from '@/lib/prisma/prisma';
import { emitServerAnalyticsEvent } from '@/lib/analytics/server-event';

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    video: { findMany: jest.fn() },
    watchHistory: { findMany: jest.fn() },
    analyticsMetricTracking: { findUnique: jest.fn() },
  },
}));

jest.mock('@/lib/analytics/server-event', () => ({
  emitServerAnalyticsEvent: jest.fn(),
}));

const now = new Date('2026-10-28T12:00:00.000Z');
const startedAt = new Date('2026-10-20T12:00:00.000Z');
const category = (value: string) => value as (typeof VIDEO_CATEGORIES)[number];
const row = (id: number, value: string) => ({ id, category: category(value) });

describe('Recommendation Novelty & Diversity', () => {
  beforeEach(() => jest.clearAllMocks());

  test('deduplicates videos and marks categories unseen in the prior 30 days as novel', () => {
    const result = summarizeFeedVideoBatch(
      [row(1, 'MUSIC'), row(1, 'MUSIC'), row(2, 'TECH'), row(3, 'TECH')],
      new Set(['MUSIC']),
    );
    expect(result.totalVideoItems).toBe(3);
    expect(result.novelVideoItems).toBe(2);
    expect(result.diversityScore).toBeGreaterThan(0);
    expect(result.diversityScore).toBeLessThan(1);
  });

  test('normalized Gini is zero for one category and one for a balanced full taxonomy', () => {
    expect(summarizeFeedVideoBatch([row(1, 'MUSIC')], new Set()).diversityScore).toBe(0);
    expect(
      summarizeFeedVideoBatch(
        VIDEO_CATEGORIES.map((item, index) => row(index + 1, item)),
        new Set(),
      ).diversityScore,
    ).toBe(1);
  });

  test('records one identified aggregate for a returned feed batch', async () => {
    (prisma.video.findMany as jest.Mock).mockResolvedValue([row(1, 'MUSIC'), row(2, 'TECH')]);
    (prisma.watchHistory.findMany as jest.Mock).mockResolvedValue([{ video: { category: 'MUSIC' } }]);
    const posts = [
      { visualMedia: [{ videoId: 1 }, { videoId: 2 }], repostOf: null },
      { visualMedia: [{ videoId: 1 }], repostOf: null },
    ];
    await recordHomeFeedVideoBatch('user-1', posts as never, now);
    expect(emitServerAnalyticsEvent).toHaveBeenCalledTimes(1);
    expect(emitServerAnalyticsEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        user_id: 'user-1',
        properties: expect.objectContaining({
          metric_version: 1,
          total_video_items: 2,
          novel_video_items: 1,
        }),
      }),
    );
    expect(prisma.watchHistory.findMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({
          userId: 'user-1',
          lastWatchedAt: { gte: new Date('2026-09-28T12:00:00.000Z') },
        }),
      }),
    );
  });

  test('ignores batches without a video and does not block feed on lookup failure', async () => {
    await recordHomeFeedVideoBatch('user-1', [{ visualMedia: [], repostOf: null }] as never, now);
    expect(emitServerAnalyticsEvent).not.toHaveBeenCalled();
    (prisma.video.findMany as jest.Mock).mockRejectedValueOnce(new Error('database down'));
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      recordHomeFeedVideoBatch('user-1', [{ visualMedia: [{ videoId: 1 }], repostOf: null }] as never, now),
    ).resolves.toBeUndefined();
    error.mockRestore();
    expect(emitServerAnalyticsEvent).not.toHaveBeenCalled();
  });

  test('weights novelty and diversity by returned video items and reports partial coverage', async () => {
    const readAggregate = jest.fn().mockResolvedValue([
      {
        batches: '2',
        total_video_items: '10',
        novel_video_items: '4',
        weighted_diversity: '6',
        invalid_batches: '0',
      },
    ]);
    const result = await getRecommendationNoveltyDiversityMetric(now, {
      readStart: async () => startedAt,
      readAggregate,
    });
    expect(result).toMatchObject({
      available: true,
      partialCoverage: true,
      batches: 2,
      noveltyRate: 0.4,
      diversityScore: 0.6,
    });
    expect(readAggregate).toHaveBeenCalledWith(startedAt, now);
  });

  test('distinguishes unarmed, empty and inconsistent data', async () => {
    const emptyRow = [
      {
        batches: 0,
        total_video_items: 0,
        novel_video_items: 0,
        weighted_diversity: 0,
        invalid_batches: 0,
      },
    ];
    expect(
      await getRecommendationNoveltyDiversityMetric(now, {
        readStart: async () => null,
        readAggregate: async () => emptyRow,
      }),
    ).toMatchObject({ status: 'not_armed', available: false });
    expect(
      await getRecommendationNoveltyDiversityMetric(now, {
        readStart: async () => startedAt,
        readAggregate: async () => emptyRow,
      }),
    ).toMatchObject({
      status: 'ready',
      available: true,
      noveltyRate: null,
      diversityScore: null,
    });
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(
      await getRecommendationNoveltyDiversityMetric(now, {
        readStart: async () => startedAt,
        readAggregate: async () => [{ ...emptyRow[0], batches: 1, novel_video_items: 2 }],
      }),
    ).toMatchObject({ status: 'unavailable', available: false });
    error.mockRestore();
  });
});
