import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type CreatorRow = { creator_id: string; qualified_views: string | number };
type RunQuery = (query: string, params: Record<string, unknown>) => Promise<CreatorRow[]>;
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: RunQuery;
};

export type ReachConcentrationMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  creatorsWithQualifiedViews: number;
  attributedQualifiedViews: number;
  top1PercentShare: number | null;
  top5PercentShare: number | null;
  top10PercentShare: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH qualified_playbacks AS (
    SELECT
      JSONExtractString(properties, 'playback_id') AS playback_id,
      any(ifNull(creator_id, '')) AS attributed_creator_id,
      uniqExact(ifNull(creator_id, '')) AS creator_ids
    FROM analytics.events
    WHERE event_name = 'QualifiedView'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND content_id IS NOT NULL
      AND content_id != ''
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'playback_id'))
      AND JSONExtractUInt(properties, 'metric_version') = 1
    GROUP BY playback_id
    HAVING creator_ids = 1 AND notEmpty(attributed_creator_id)
  )
  SELECT attributed_creator_id AS creator_id, count() AS qualified_views
  FROM qualified_playbacks
  GROUP BY attributed_creator_id
`;

function parseCount(value: string | number): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count <= 0) throw new Error('Invalid creator qualified-view count');
  return count;
}

function shareForTopPercent(sortedCounts: number[], total: number, percent: number): number | null {
  if (total === 0) return null;
  const topCount = Math.max(1, Math.ceil((sortedCounts.length * percent) / 100));
  const topViews = sortedCounts.slice(0, topCount).reduce((sum, count) => sum + count, 0);
  return Math.round((topViews / total) * 10_000) / 10_000;
}

/** Share of attributed, distinct qualified playbacks earned by the top 1/5/10% of viewed creators. */
export async function getReachConcentrationMetric(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<ReachConcentrationMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const unavailable: ReachConcentrationMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    creatorsWithQualifiedViews: 0,
    attributedQualifiedViews: 0,
    top1PercentShare: null,
    top5PercentShare: null,
    top10PercentShare: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = 'reach_concentration'
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return unavailable;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > end) {
      throw new Error('Invalid reach concentration tracking start');
    }
    const effectiveStart = new Date(Math.max(start.getTime(), trackingStart.getTime()));
    const base: ReachConcentrationMetric = {
      ...unavailable,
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
        ).json()) as CreatorRow[]);

    const seen = new Set<string>();
    const counts = rows.map((row) => {
      if (typeof row.creator_id !== 'string' || !row.creator_id.trim() || seen.has(row.creator_id)) {
        throw new Error('Invalid or duplicate creator attribution');
      }
      seen.add(row.creator_id);
      return parseCount(row.qualified_views);
    });
    counts.sort((a, b) => b - a);
    const total = counts.reduce((sum, count) => sum + count, 0);
    if (!Number.isSafeInteger(total)) throw new Error('Invalid total qualified views');

    return {
      ...base,
      available: true,
      status: 'ready',
      creatorsWithQualifiedViews: counts.length,
      attributedQualifiedViews: total,
      top1PercentShare: shareForTopPercent(counts, total, 1),
      top5PercentShare: shareForTopPercent(counts, total, 5),
      top10PercentShare: shareForTopPercent(counts, total, 10),
    };
  } catch (error) {
    console.error('[reach-concentration] Query unavailable:', error);
    return { ...unavailable, status: 'unavailable' };
  }
}
