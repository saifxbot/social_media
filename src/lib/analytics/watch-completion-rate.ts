import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 86400000;

type Counts = { started: string | number; completed: string | number };
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Counts[]>;
};

export type WatchCompletionRateMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  started: number;
  completed: number;
  rate: number | null;
};

const QUERY = `
  WITH attempts AS (
    SELECT content_id, JSONExtractString(properties, 'playback_id') AS playback_id,
      countIf(event_name = 'VideoPlaybackStarted') AS starts,
      countIf(event_name = 'VideoPlaybackCompleted') AS finishes
    FROM analytics.events
    WHERE timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND event_name IN ('VideoPlaybackStarted', 'VideoPlaybackCompleted')
      AND content_id IS NOT NULL AND content_id != ''
      AND isValidJSON(properties)
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND notEmpty(JSONExtractString(properties, 'playback_id'))
    GROUP BY content_id, playback_id
  )
  SELECT countIf(starts > 0) AS started,
    countIf(starts > 0 AND finishes > 0) AS completed
  FROM attempts
`;

function count(value: string | number): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid watch completion count');
  return parsed;
}

export async function getWatchCompletionRateMetric(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<WatchCompletionRateMetric> {
  const start = new Date(now.getTime() - PERIOD_MS);
  const empty: WatchCompletionRateMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    started: 0,
    completed: 0,
    rate: null,
  };

  try {
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = 'watch_completion_rate_v2'
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > now) {
      throw new Error('Invalid watch completion tracking start');
    }
    const base = {
      ...empty,
      trackingStartedAt: trackingStart.toISOString(),
      partialCoverage: trackingStart > start,
    };
    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...base, status: 'unavailable' };
    const params = {
      window_start: new Date(Math.max(start.getTime(), trackingStart.getTime()))
        .toISOString()
        .replace('T', ' ')
        .replace('Z', ''),
      window_end: now.toISOString().replace('T', ' ').replace('Z', ''),
    };
    const rows = dependencies.runQuery
      ? await dependencies.runQuery(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as Counts[]);
    if (rows.length !== 1) throw new Error('Missing watch completion counts');
    const started = count(rows[0].started);
    const completed = count(rows[0].completed);
    if (completed > started) throw new Error('Impossible watch completion counts');
    return {
      ...base,
      available: true,
      status: 'ready',
      started,
      completed,
      rate: started === 0 ? null : Math.round((completed / started) * 10000) / 10000,
    };
  } catch (error) {
    console.error('[watch-completion-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
