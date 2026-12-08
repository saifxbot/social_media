import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'feed_impression_to_qualified_view_rate';

type Row = { eligible_impressions: unknown; qualified_impressions: unknown };
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Row[]>;
};

export type FeedImpressionQualifiedViewRateMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  eligibleImpressions: number;
  qualifiedImpressions: number;
  rate: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH eligible AS (
    SELECT
      JSONExtractString(properties, 'exposure_id') AS exposure_id,
      any(ifNull(user_id, '')) AS user_id,
      any(session_id) AS session_id,
      any(ifNull(content_id, '')) AS content_id
    FROM analytics.events
    WHERE event_name = 'ContentExposed'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND notEmpty(ifNull(content_id, ''))
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'exposure_id'))
      AND JSONExtractString(properties, 'object_type') = 'video'
      AND JSONExtractString(properties, 'content_source') = 'homepage_feed'
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND JSONExtractUInt(properties, 'visible_ms') >= 1000
      AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
    GROUP BY exposure_id
    HAVING uniqExact(ifNull(user_id, '')) = 1
       AND uniqExact(session_id) = 1
       AND uniqExact(ifNull(content_id, '')) = 1
  ), qualified AS (
    SELECT
      JSONExtractString(properties, 'exposure_id') AS exposure_id,
      any(ifNull(user_id, '')) AS user_id,
      any(session_id) AS session_id,
      any(ifNull(content_id, '')) AS content_id
    FROM analytics.events
    WHERE event_name = 'QualifiedView'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND notEmpty(ifNull(content_id, ''))
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'exposure_id'))
      AND notEmpty(JSONExtractString(properties, 'playback_id'))
      AND JSONExtractString(properties, 'content_source') = 'homepage_feed'
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND JSONExtractUInt(properties, 'active_watch_ms') >= 3000
      AND JSONExtractUInt(properties, 'required_watch_ms') >= 3000
      AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
    GROUP BY exposure_id
    HAVING uniqExact(ifNull(user_id, '')) = 1
       AND uniqExact(session_id) = 1
       AND uniqExact(ifNull(content_id, '')) = 1
  )
  SELECT count() AS eligible_impressions,
         countIf(notEmpty(qualified.exposure_id)) AS qualified_impressions
  FROM eligible
  LEFT JOIN qualified ON eligible.exposure_id = qualified.exposure_id
    AND eligible.user_id = qualified.user_id
    AND eligible.session_id = qualified.session_id
    AND eligible.content_id = qualified.content_id
`;

function count(value: unknown): number {
  if (value === null || value === undefined || value === '') throw new Error('Missing feed-qualified-view count');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid feed-qualified-view count');
  return parsed;
}

/** Share of eligible signed-in feed-video impressions producing a matched qualified view. */
export async function getFeedImpressionQualifiedViewRate(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<FeedImpressionQualifiedViewRateMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: FeedImpressionQualifiedViewRateMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    eligibleImpressions: 0,
    qualifiedImpressions: 0,
    rate: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = ${METRIC_KEY}
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > end) {
      throw new Error('Invalid feed-qualified-view tracking start');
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
      : ((await (await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })).json()) as Row[]);
    if (rows.length !== 1) throw new Error('Missing feed-qualified-view result');
    const eligibleImpressions = count(rows[0].eligible_impressions);
    const qualifiedImpressions = count(rows[0].qualified_impressions);
    if (qualifiedImpressions > eligibleImpressions) throw new Error('Inconsistent feed-qualified-view counts');
    return {
      ...base,
      available: true,
      status: 'ready',
      eligibleImpressions,
      qualifiedImpressions,
      rate: eligibleImpressions > 0 ? Math.round((qualifiedImpressions / eligibleImpressions) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[feed-impression-qualified-view-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
