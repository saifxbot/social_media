import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30 as const;
const DAY_MS = 86_400_000;
const KEY = 'crash_free_sessions';

type Counts = { total_sessions: string | number; crashed_sessions: string | number };
type Dependencies = {
  readStart: () => Promise<Date | null>;
  readCounts: (start: Date, end: Date) => Promise<Counts[]>;
};

export type CrashFreeSessionsMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  totalSessions: number;
  crashedSessions: number;
  crashFreeSessions: number;
  crashFreeRate: number | null;
  window: { start: string | null; end: string };
};

function query(start: Date, end: Date): string {
  const startMs = start.getTime();
  const endMs = end.getTime();
  return [
    'WITH starts AS (',
    " SELECT JSONExtractString(properties, 'session_instance_id') AS instance_id, min(timestamp) AS started_at",
    ' FROM analytics.events',
    " WHERE event_name = 'SessionStarted'",
    " AND platform = 'web'",
    ' AND isValidJSON(properties)',
    " AND JSONExtractString(properties, 'session_instance_id') != ''",
    ` AND timestamp >= fromUnixTimestamp64Milli(${startMs})`,
    ` AND timestamp < fromUnixTimestamp64Milli(${endMs})`,
    ' GROUP BY instance_id',
    '), crashes AS (',
    " SELECT JSONExtractString(properties, 'session_instance_id') AS instance_id, min(timestamp) AS crashed_at",
    ' FROM analytics.events',
    " WHERE event_name = 'SessionCrashRecorded'",
    " AND platform = 'web'",
    ' AND isValidJSON(properties)',
    " AND JSONExtractUInt(properties, 'metric_version') = 1",
    " AND JSONExtractString(properties, 'error_kind') IN ('uncaught_error', 'unhandled_rejection')",
    " AND JSONExtractString(properties, 'session_instance_id') != ''",
    ` AND timestamp >= fromUnixTimestamp64Milli(${startMs})`,
    ` AND timestamp < fromUnixTimestamp64Milli(${endMs})`,
    ' GROUP BY instance_id',
    ')',
    'SELECT count() AS total_sessions,',
    ' countIf(crashes.crashed_at >= starts.started_at) AS crashed_sessions',
    'FROM starts LEFT JOIN crashes USING (instance_id)',
  ].join('\n');
}

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readCounts: async (start, end) => {
    const client = getClickHouseClient();
    if (!client) throw new Error('ClickHouse is not configured');
    const result = await client.query({ query: query(start, end), format: 'JSONEachRow' });
    return (await result.json()) as Counts[];
  },
};

function count(value: string | number): number {
  const parsed = Number(value);
  if (value == null || String(value).trim() === '' || !Number.isSafeInteger(parsed) || parsed < 0)
    throw new Error('Invalid crash-free session count');
  return parsed;
}

/** Browser-reported uncaught exceptions are the crash proxy; process exits cannot be observed. */
export async function getCrashFreeSessionsMetric(now = new Date(), dependencies: Dependencies = defaultDependencies) {
  const empty: CrashFreeSessionsMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: true,
    totalSessions: 0,
    crashedSessions: 0,
    crashFreeSessions: 0,
    crashFreeRate: null,
    window: { start: null, end: now.toISOString() },
  };
  try {
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid reporting time');
    const armed = await dependencies.readStart();
    if (!armed) return empty;
    if (!Number.isFinite(armed.getTime()) || armed > now) throw new Error('Invalid tracking start');
    const start = new Date(Math.max(armed.getTime(), now.getTime() - PERIOD_DAYS * DAY_MS));
    const base = {
      ...empty,
      partialCoverage: start.getTime() > now.getTime() - PERIOD_DAYS * DAY_MS,
      window: { start: start.toISOString(), end: now.toISOString() },
    };
    const rows = await dependencies.readCounts(start, now);
    if (rows.length !== 1) throw new Error('Missing or ambiguous crash-free session counts');
    const totalSessions = count(rows[0].total_sessions);
    const crashedSessions = count(rows[0].crashed_sessions);
    if (crashedSessions > totalSessions) throw new Error('Crashes exceed sessions');
    const crashFreeSessions = totalSessions - crashedSessions;
    return {
      ...base,
      available: true,
      status: 'ready' as const,
      totalSessions,
      crashedSessions,
      crashFreeSessions,
      crashFreeRate: totalSessions ? Math.round((crashFreeSessions / totalSessions) * 10_000) / 10_000 : null,
    };
  } catch (error) {
    console.error('[crash-free-sessions] Query unavailable:', error);
    return { ...empty, status: 'unavailable' as const };
  }
}

export const crashFreeSessionsQueryForTest = query;
