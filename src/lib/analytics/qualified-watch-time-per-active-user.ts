import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'qualified_watch_time_per_active_user';

type Row = {
  qualified_watch_ms: string | number;
  qualified_playbacks: string | number;
  active_users: string | number;
};
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Row[]>;
};

export type QualifiedWatchTimePerActiveUserMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  qualifiedPlaybacks: number;
  activeUsers: number;
  totalQualifiedWatchSeconds: number;
  secondsPerActiveUser: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  SELECT
    watch.qualified_watch_ms AS qualified_watch_ms,
    watch.qualified_playbacks AS qualified_playbacks,
    users.active_users AS active_users
  FROM (
    SELECT ifNull(sum(active_watch_ms), 0) AS qualified_watch_ms,
           count() AS qualified_playbacks
    FROM (
      SELECT
        JSONExtractString(properties, 'playback_id') AS playback_id,
        max(JSONExtractUInt(properties, 'active_watch_ms')) AS active_watch_ms,
        uniqExact(ifNull(user_id, '')) AS attributed_users,
        uniqExact(ifNull(content_id, '')) AS attributed_content
      FROM analytics.events
      WHERE event_name = 'QualifiedWatchTime'
        AND platform = 'web'
        AND timestamp >= {window_start:DateTime64(3, 'UTC')}
        AND timestamp < {window_end:DateTime64(3, 'UTC')}
        AND notEmpty(ifNull(user_id, ''))
        AND notEmpty(ifNull(content_id, ''))
        AND isValidJSON(properties)
        AND notEmpty(JSONExtractString(properties, 'playback_id'))
        AND JSONExtractUInt(properties, 'metric_version') = 1
      GROUP BY playback_id
      HAVING attributed_users = 1 AND attributed_content = 1
        AND active_watch_ms >= 3000
    )
  ) AS watch
  CROSS JOIN (
    SELECT uniqExactIf(ifNull(user_id, ''), notEmpty(ifNull(user_id, ''))) AS active_users
    FROM analytics.events
    WHERE timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND platform = 'web'
  ) AS users
`;

function parseCount(value: string | number): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) throw new Error('Invalid qualified-watch count');
  return result;
}

function round2(value: number): number {
  if (!Number.isFinite(value)) throw new Error('Invalid qualified-watch rate');
  return Math.round(value * 100) / 100;
}

/** Foreground active watch seconds on qualified signed-in web playbacks per active signed-in web user. */
export async function getQualifiedWatchTimePerActiveUser(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<QualifiedWatchTimePerActiveUserMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: QualifiedWatchTimePerActiveUserMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    qualifiedPlaybacks: 0,
    activeUsers: 0,
    totalQualifiedWatchSeconds: 0,
    secondsPerActiveUser: null,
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
      throw new Error('Invalid qualified-watch tracking start');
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
    if (rows.length !== 1) throw new Error('Missing qualified-watch result');

    const watchMs = parseCount(rows[0].qualified_watch_ms);
    const qualifiedPlaybacks = parseCount(rows[0].qualified_playbacks);
    const activeUsers = parseCount(rows[0].active_users);
    if (watchMs < qualifiedPlaybacks * 3000 || (watchMs > 0 && activeUsers === 0)) {
      throw new Error('Inconsistent qualified-watch result');
    }
    return {
      ...base,
      available: true,
      status: 'ready',
      qualifiedPlaybacks,
      activeUsers,
      totalQualifiedWatchSeconds: round2(watchMs / 1000),
      secondsPerActiveUser: activeUsers > 0 ? round2(watchMs / (1000 * activeUsers)) : null,
    };
  } catch (error) {
    console.error('[qualified-watch-time] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
