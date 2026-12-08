import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30 as const;
const PERIOD_MS = PERIOD_DAYS * 86_400_000;
// A result can be clicked within 10 minutes of search and consumed within 10 more.
const OUTCOME_MS = 20 * 60_000;
const METRIC_KEY = 'search_success_rate';

type Row = { total_search_sessions: unknown; successful_search_sessions: unknown };
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Row[]>;
};

export type SearchSuccessRateMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'ready' | 'unavailable';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  totalSearchSessions: number;
  successfulSearchSessions: number;
  searchSuccessRate: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH searches AS (
    SELECT
      session_id,
      JSONExtractString(properties, 'search_id') AS search_id,
      min(timestamp) AS search_at
    FROM analytics.events
    WHERE event_name = 'SearchPerformed'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND notEmpty(session_id)
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'search_id'))
      AND JSONExtractString(properties, 'context') IN ('channels_page', 'feed_channels_page')
    GROUP BY session_id, search_id
  ), clicks AS (
    SELECT
      ifNull(user_id, '') AS user_id,
      session_id,
      JSONExtractString(properties, 'search_id') AS search_id,
      JSONExtractString(properties, 'result_type') AS result_type,
      JSONExtractString(properties, 'result_content_id') AS result_content_id,
      min(timestamp) AS click_at
    FROM analytics.events
    WHERE event_name = 'SearchResultClicked'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {outcome_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND isValidJSON(properties)
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND notEmpty(JSONExtractString(properties, 'search_id'))
      AND JSONExtractString(properties, 'result_type') IN ('channel', 'video')
      AND notEmpty(JSONExtractString(properties, 'result_content_id'))
      AND JSONExtractString(properties, 'context') IN ('channels_page', 'feed_channels_page')
    GROUP BY user_id, session_id, search_id, result_type, result_content_id
  ), consumed AS (
    SELECT
      ifNull(user_id, '') AS user_id,
      session_id,
      JSONExtractString(properties, 'search_id') AS search_id,
      JSONExtractString(properties, 'result_type') AS result_type,
      JSONExtractString(properties, 'result_content_id') AS result_content_id,
      min(timestamp) AS consumed_at
    FROM analytics.events
    WHERE event_name = 'SearchResultConsumed'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {outcome_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND isValidJSON(properties)
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND JSONExtractUInt(properties, 'required_consumption_ms') = 30000
      AND JSONExtractUInt(properties, 'active_consumption_ms') >= 30000
      AND notEmpty(JSONExtractString(properties, 'search_id'))
      AND JSONExtractString(properties, 'result_type') IN ('channel', 'video')
      AND notEmpty(JSONExtractString(properties, 'result_content_id'))
      AND JSONExtractString(properties, 'context') IN ('channels_page', 'feed_channels_page')
    GROUP BY user_id, session_id, search_id, result_type, result_content_id
  ), sessions AS (
    SELECT
      s.session_id,
      countIf(
        c.click_at >= s.search_at
        AND c.click_at <= s.search_at + INTERVAL 10 MINUTE
        AND o.consumed_at >= c.click_at
        AND o.consumed_at <= c.click_at + INTERVAL 10 MINUTE
      ) AS successful_pairs
    FROM searches AS s
    LEFT JOIN clicks AS c ON s.session_id = c.session_id
      AND s.search_id = c.search_id
    LEFT JOIN consumed AS o ON c.user_id = o.user_id
      AND c.session_id = o.session_id
      AND c.search_id = o.search_id
      AND c.result_type = o.result_type
      AND c.result_content_id = o.result_content_id
    GROUP BY s.session_id
  )
  SELECT
    count() AS total_search_sessions,
    countIf(successful_pairs > 0) AS successful_search_sessions
  FROM sessions
`;

function parseCount(value: unknown): number {
  if (value === null || value === undefined || value === '') throw new Error('Missing search-session count');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid search-session count');
  return parsed;
}

/** A session succeeds when any searched result is clicked and actively consumed for 30 seconds. */
export async function getSearchSuccessRateMetric(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<SearchSuccessRateMetric> {
  const validNow = now instanceof Date && Number.isFinite(now.getTime());
  const end = new Date((validNow ? now.getTime() : Date.now()) - OUTCOME_MS);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: SearchSuccessRateMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    totalSearchSessions: 0,
    successfulSearchSessions: 0,
    searchSuccessRate: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };
  try {
    if (!validNow) throw new Error('Invalid reporting time');
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = ${METRIC_KEY}
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > now) {
      throw new Error('Invalid search-success tracking start');
    }
    const effectiveStart = new Date(Math.max(start.getTime(), trackingStart.getTime()));
    const base: SearchSuccessRateMetric = {
      ...empty,
      partialCoverage: effectiveStart > start,
      trackingStartedAt: trackingStart.toISOString(),
      window: { start: effectiveStart.toISOString(), end: end.toISOString() },
    };
    if (effectiveStart >= end) return { ...base, status: 'collecting' };
    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...base, status: 'unavailable' };
    const format = (date: Date) => date.toISOString().replace('T', ' ').replace('Z', '');
    const params = {
      window_start: format(effectiveStart),
      window_end: format(end),
      outcome_end: format(now),
    };
    const rows = dependencies.runQuery
      ? await dependencies.runQuery(QUERY, params)
      : ((await (await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })).json()) as Row[]);
    if (rows.length !== 1) throw new Error('Missing or ambiguous search-success result');
    const totalSearchSessions = parseCount(rows[0].total_search_sessions);
    const successfulSearchSessions = parseCount(rows[0].successful_search_sessions);
    if (successfulSearchSessions > totalSearchSessions) throw new Error('Search successes exceed searched sessions');
    return {
      ...base,
      available: true,
      status: 'ready',
      totalSearchSessions,
      successfulSearchSessions,
      searchSuccessRate:
        totalSearchSessions === 0 ? null : Math.round((successfulSearchSessions / totalSearchSessions) * 10000) / 10000,
    };
  } catch (error) {
    console.error('[search-success-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
