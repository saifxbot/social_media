import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type Counts = {
  qualified_views: string | number;
  likes: string | number;
  comments: string | number;
  shares: string | number;
  saves: string | number;
};
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Counts[]>;
};

export type EngagementPerQualifiedViewMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  qualifiedViews: number;
  likes: number;
  comments: number;
  shares: number;
  saves: number;
  likesPer100Views: number | null;
  commentsPer100Views: number | null;
  sharesPer100Views: number | null;
  savesPer100Views: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  SELECT
    uniqExactIf(JSONExtractString(properties, 'playback_id'),
      event_name = 'QualifiedView'
      AND notEmpty(JSONExtractString(properties, 'playback_id'))
      AND JSONExtractUInt(properties, 'metric_version') = 1) AS qualified_views,
    uniqExactIf(event_id,
      event_name = 'LikeAdded' AND JSONExtractString(properties, 'object_type') = 'video') AS likes,
    uniqExactIf(event_id,
      event_name = 'CommentSubmitted' AND JSONExtractString(properties, 'object_type') = 'video') AS comments,
    uniqExactIf(event_id,
      event_name = 'ShareInitiated' AND JSONExtractString(properties, 'object_type') = 'video') AS shares,
    uniqExactIf(event_id,
      event_name = 'VideoSaved' AND JSONExtractString(properties, 'object_type') = 'video'
      AND JSONExtractUInt(properties, 'metric_version') = 1) AS saves
  FROM analytics.events
  WHERE timestamp >= {window_start:DateTime64(3, 'UTC')}
    AND timestamp < {window_end:DateTime64(3, 'UTC')}
    AND content_id IS NOT NULL AND content_id != ''
    AND isValidJSON(properties)
    AND event_name IN ('QualifiedView', 'LikeAdded', 'CommentSubmitted', 'ShareInitiated', 'VideoSaved')
`;

function count(value: string | number): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid engagement count');
  return parsed;
}

function per100(actions: number, views: number): number | null {
  if (views === 0) return null;
  const rate = (actions / views) * 100;
  if (!Number.isFinite(rate)) throw new Error('Invalid engagement rate');
  return Math.round(rate * 100) / 100;
}

/** Counts video actions per 100 distinct qualified playbacks, not unique-viewer conversion. */
export async function getEngagementPerQualifiedView(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<EngagementPerQualifiedViewMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: EngagementPerQualifiedViewMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    qualifiedViews: 0,
    likes: 0,
    comments: 0,
    shares: 0,
    saves: 0,
    likesPer100Views: null,
    commentsPer100Views: null,
    sharesPer100Views: null,
    savesPer100Views: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = 'engagement_per_qualified_view'
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > end) {
      throw new Error('Invalid engagement tracking start');
    }

    const effectiveStart = new Date(Math.max(start.getTime(), trackingStart.getTime()));
    const base = {
      ...empty,
      partialCoverage: effectiveStart > start,
      trackingStartedAt: trackingStart.toISOString(),
      window: { start: effectiveStart.toISOString(), end: end.toISOString() },
    };
    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...base, status: 'unavailable' };

    const params = {
      window_start: effectiveStart.toISOString().replace('T', ' ').replace('Z', ''),
      window_end: end.toISOString().replace('T', ' ').replace('Z', ''),
    };
    const rows = dependencies.runQuery
      ? await dependencies.runQuery(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as Counts[]);
    if (rows.length !== 1) throw new Error('Missing engagement counts');

    const qualifiedViews = count(rows[0].qualified_views);
    const likes = count(rows[0].likes);
    const comments = count(rows[0].comments);
    const shares = count(rows[0].shares);
    const saves = count(rows[0].saves);
    return {
      ...base,
      available: true,
      status: 'ready',
      qualifiedViews,
      likes,
      comments,
      shares,
      saves,
      likesPer100Views: per100(likes, qualifiedViews),
      commentsPer100Views: per100(comments, qualifiedViews),
      sharesPer100Views: per100(shares, qualifiedViews),
      savesPer100Views: per100(saves, qualifiedViews),
    };
  } catch (error) {
    console.error('[engagement-per-qualified-view] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
