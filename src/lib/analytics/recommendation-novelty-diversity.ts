import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';
import { EVENTS } from '@/lib/analytics-events';
import { emitServerAnalyticsEvent } from '@/lib/analytics/server-event';
import type { GetPost } from '@/types/definitions';
import { VideoCategory } from '@prisma/client';

const DAY_MS = 86_400_000;
const WINDOW_DAYS = 30 as const;
const METRIC_KEY = 'recommendation_novelty_diversity';
const SOURCE = 'signed_in_home_feed';

export const VIDEO_CATEGORIES = Object.values(VideoCategory);

type Category = (typeof VIDEO_CATEGORIES)[number];
type VideoRow = { id: number; category: Category };
type Summary = {
  totalVideoItems: number;
  novelVideoItems: number;
  diversityScore: number;
};
type AggregateRow = {
  batches: string | number;
  total_video_items: string | number;
  novel_video_items: string | number;
  weighted_diversity: string | number;
  invalid_batches: string | number;
};

export type RecommendationNoveltyDiversityMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  batches: number;
  totalVideoItems: number;
  novelVideoItems: number;
  noveltyRate: number | null;
  diversityScore: number | null;
  trackingStartedAt: string | null;
};

type Dependencies = {
  readStart: () => Promise<Date | null>;
  readAggregate: (start: Date, end: Date) => Promise<AggregateRow[]>;
};

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: METRIC_KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readAggregate: async (start, end) => {
    const ch = getClickHouseClient();
    if (!ch) throw new Error('ClickHouse is not configured');
    const query = `
      SELECT
        count() AS batches,
        sum(JSONExtractUInt(properties, 'total_video_items')) AS total_video_items,
        sum(JSONExtractUInt(properties, 'novel_video_items')) AS novel_video_items,
        sum(JSONExtractFloat(properties, 'diversity_score') *
            JSONExtractUInt(properties, 'total_video_items')) AS weighted_diversity,
        countIf(
          NOT isValidJSON(properties)
          OR JSONExtractUInt(properties, 'total_video_items') = 0
          OR JSONExtractUInt(properties, 'novel_video_items') >
             JSONExtractUInt(properties, 'total_video_items')
          OR JSONExtractFloat(properties, 'diversity_score') < 0
          OR JSONExtractFloat(properties, 'diversity_score') > 1
        ) AS invalid_batches
      FROM analytics.events
      WHERE event_name = '${EVENTS.FEED_VIDEO_BATCH_EVALUATED}'
        AND user_id IS NOT NULL AND length(user_id) > 0
        AND isValidJSON(properties)
        AND JSONExtractUInt(properties, 'metric_version') = 1
        AND JSONExtractString(properties, 'source') = '${SOURCE}'
        AND timestamp >= fromUnixTimestamp64Milli(${start.getTime()})
        AND timestamp < fromUnixTimestamp64Milli(${end.getTime()})
    `;
    const result = await ch.query({ query, format: 'JSONEachRow' });
    return (await result.json()) as AggregateRow[];
  },
};

/** One batch is a set of distinct returned videos, not a visual impression. */
export function summarizeFeedVideoBatch(videos: VideoRow[], watchedCategories: ReadonlySet<string>): Summary {
  const seenIds = new Set<number>();
  const counts = new Map<string, number>(VIDEO_CATEGORIES.map((category) => [category, 0]));
  let novelVideoItems = 0;
  for (const video of videos) {
    if (!Number.isSafeInteger(video.id) || video.id <= 0 || seenIds.has(video.id)) continue;
    if (!counts.has(video.category)) continue;
    seenIds.add(video.id);
    counts.set(video.category, counts.get(video.category)! + 1);
    if (!watchedCategories.has(video.category)) novelVideoItems++;
  }
  const totalVideoItems = seenIds.size;
  if (totalVideoItems === 0) return { totalVideoItems: 0, novelVideoItems: 0, diversityScore: 0 };
  const values = [...counts.values()];
  let difference = 0;
  for (const a of values) for (const b of values) difference += Math.abs(a - b);
  const gini = difference / (2 * values.length * totalVideoItems);
  const diversityScore = 1 - gini / ((values.length - 1) / values.length);
  return {
    totalVideoItems,
    novelVideoItems,
    diversityScore: Math.max(0, Math.min(1, Math.round(diversityScore * 10000) / 10000)),
  };
}

/** Records video items returned by the signed-in home feed. Never blocks the feed. */
export async function recordHomeFeedVideoBatch(
  viewerId: string,
  posts: GetPost[],
  now: Date = new Date(),
): Promise<void> {
  if (!viewerId || !Number.isFinite(now.getTime())) return;
  const ids = new Set<number>();
  for (const post of posts) {
    for (const media of [
      ...(post.visualMedia ?? []),
      ...(post.repostOf?.visualMedia ?? []),
      ...(post.quoteOf?.visualMedia ?? []),
    ]) {
      if (Number.isSafeInteger(media.videoId) && media.videoId! > 0) ids.add(media.videoId!);
    }
  }
  if (ids.size === 0) return;
  try {
    const [videos, watched] = await Promise.all([
      prisma.video.findMany({
        where: { id: { in: [...ids] } },
        select: { id: true, category: true },
      }),
      prisma.watchHistory.findMany({
        where: {
          userId: viewerId,
          lastWatchedAt: {
            gte: new Date(now.getTime() - WINDOW_DAYS * DAY_MS),
          },
        },
        select: { video: { select: { category: true } } },
      }),
    ]);
    const summary = summarizeFeedVideoBatch(videos, new Set(watched.map((item) => item.video.category)));
    if (summary.totalVideoItems === 0) return;
    emitServerAnalyticsEvent({
      event_name: EVENTS.FEED_VIDEO_BATCH_EVALUATED,
      user_id: viewerId,
      properties: {
        metric_version: 1,
        source: SOURCE,
        total_video_items: summary.totalVideoItems,
        novel_video_items: summary.novelVideoItems,
        diversity_score: summary.diversityScore,
      },
    });
  } catch (error) {
    console.error('[recommendation-novelty-diversity] Batch tracking unavailable:', error);
  }
}

/** Video-item-weighted novelty and diversity across signed-in home-feed batches. */
export async function getRecommendationNoveltyDiversityMetric(
  now: Date = new Date(),
  deps: Dependencies = defaultDependencies,
): Promise<RecommendationNoveltyDiversityMetric> {
  const empty: RecommendationNoveltyDiversityMetric = {
    available: false,
    status: 'unavailable',
    periodDays: WINDOW_DAYS,
    partialCoverage: false,
    batches: 0,
    totalVideoItems: 0,
    novelVideoItems: 0,
    noveltyRate: null,
    diversityScore: null,
    trackingStartedAt: null,
  };
  try {
    if (!Number.isFinite(now.getTime())) return empty;
    const startedAt = await deps.readStart();
    if (!startedAt) return { ...empty, status: 'not_armed' };
    if (!Number.isFinite(startedAt.getTime()) || startedAt > now) return empty;
    const start = new Date(Math.max(startedAt.getTime(), now.getTime() - WINDOW_DAYS * DAY_MS));
    const rows = await deps.readAggregate(start, now);
    if (rows.length !== 1) throw new Error('Missing or ambiguous batch aggregate');
    const row = rows[0];
    const batches = Number(row.batches);
    const totalVideoItems = Number(row.total_video_items);
    const novelVideoItems = Number(row.novel_video_items);
    const weightedDiversity = Number(row.weighted_diversity);
    const invalidBatches = Number(row.invalid_batches);
    if (
      ![batches, totalVideoItems, novelVideoItems, weightedDiversity, invalidBatches].every(Number.isFinite) ||
      ![batches, totalVideoItems, novelVideoItems, invalidBatches].every(Number.isSafeInteger) ||
      batches < 0 ||
      totalVideoItems < batches ||
      novelVideoItems < 0 ||
      novelVideoItems > totalVideoItems ||
      invalidBatches !== 0 ||
      weightedDiversity < 0 ||
      weightedDiversity > totalVideoItems
    )
      throw new Error('Inconsistent recommendation batch aggregate');
    return {
      available: true,
      status: 'ready',
      periodDays: WINDOW_DAYS,
      partialCoverage: start.getTime() > now.getTime() - WINDOW_DAYS * DAY_MS,
      batches,
      totalVideoItems,
      novelVideoItems,
      noveltyRate: totalVideoItems ? Math.round((novelVideoItems / totalVideoItems) * 10000) / 10000 : null,
      diversityScore: totalVideoItems ? Math.round((weightedDiversity / totalVideoItems) * 10000) / 10000 : null,
      trackingStartedAt: startedAt.toISOString(),
    };
  } catch (error) {
    console.error('[recommendation-novelty-diversity] Query unavailable:', error);
    return empty;
  }
}
