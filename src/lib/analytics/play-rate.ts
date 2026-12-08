import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'play_rate';

type Row = { eligible_impressions: unknown; play_starts: unknown };
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Row[]>;
};

export type PlayRateMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  eligibleImpressions: number;
  playStarts: number;
  playRate: number | null;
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
  ), played AS (
    SELECT
      JSONExtractString(properties, 'exposure_id') AS exposure_id,
      any(ifNull(user_id, '')) AS user_id,
      any(session_id) AS session_id,
      any(ifNull(content_id, '')) AS content_id
    FROM analytics.events
    WHERE event_name = 'VideoPlayStarted'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND notEmpty(ifNull(content_id, ''))
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'exposure_id'))
      AND JSONExtractString(properties, 'content_source') = 'homepage_feed'
    GROUP BY exposure_id
    HAVING uniqExact(ifNull(user_id, '')) = 1
       AND uniqExact(session_id) = 1
       AND uniqExact(ifNull(content_id, '')) = 1
  )
  SELECT count() AS eligible_impressions,
         countIf(notEmpty(played.exposure_id)) AS play_starts
  FROM eligible
  LEFT JOIN played ON eligible.exposure_id = played.exposure_id
    AND eligible.user_id = played.user_id
    AND eligible.session_id = played.session_id
    AND eligible.content_id = played.content_id
`;

function count(value: unknown): number {
  if (value === null || value === undefined || value === '') throw new Error('Missing play-rate count');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid play-rate count');
  return parsed;
}

/** First actual feed play per eligible, signed-in web video impression. */
export async function getPlayRateMetric(now = new Date(), dependencies: Dependencies = {}): Promise<PlayRateMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: PlayRateMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    eligibleImpressions: 0,
    playStarts: 0,
    playRate: null,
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
      throw new Error('Invalid play-rate tracking start');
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
    if (rows.length !== 1) throw new Error('Missing play-rate result');
    const eligibleImpressions = count(rows[0].eligible_impressions);
    const playStarts = count(rows[0].play_starts);
    if (playStarts > eligibleImpressions) throw new Error('Inconsistent play-rate counts');
    return {
      ...base,
      available: true,
      status: 'ready',
      eligibleImpressions,
      playStarts,
      playRate: eligibleImpressions > 0 ? Math.round((playStarts / eligibleImpressions) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[play-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
