import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type SessionRow = { total_sessions: string | number; engaged_sessions: string | number };
type RunQuery = (query: string, params: Record<string, unknown>) => Promise<SessionRow[]>;

export type EngagedSessionRateMetric = {
  available: boolean;
  periodDays: 30;
  totalSessions: number;
  engagedSessions: number;
  engagedSessionRate: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH
    starts AS (
      SELECT
        JSONExtractString(properties, 'session_instance_id') AS instance_id,
        min(timestamp) AS started_at
      FROM analytics.events
      WHERE event_name = 'SessionStarted'
        AND timestamp >= {window_start:DateTime64(3, 'UTC')}
        AND timestamp < {window_end:DateTime64(3, 'UTC')}
        AND isValidJSON(properties)
        AND notEmpty(JSONExtractString(properties, 'session_instance_id'))
      GROUP BY instance_id
    ),
    actions AS (
      SELECT
        JSONExtractString(properties, 'session_instance_id') AS instance_id,
        min(timestamp) AS first_action_at
      FROM analytics.events
      WHERE event_name IN ('QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated')
        AND timestamp >= {window_start:DateTime64(3, 'UTC')}
        AND timestamp < {window_end:DateTime64(3, 'UTC')}
        AND isValidJSON(properties)
        AND notEmpty(JSONExtractString(properties, 'session_instance_id'))
      GROUP BY instance_id
    )
  SELECT
    count() AS total_sessions,
    countIf(actions.first_action_at >= starts.started_at) AS engaged_sessions
  FROM starts
  LEFT JOIN actions USING (instance_id)
`;

function parseCount(value: string | number | undefined): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid engaged session count');
  return count;
}

/** Post-deploy, rolling session-start cohort; a share means initiation, not external completion. */
export async function getEngagedSessionRate(
  now: Date = new Date(),
  runQuery?: RunQuery,
): Promise<EngagedSessionRateMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const unavailable: EngagedSessionRateMetric = {
    available: false,
    periodDays: PERIOD_DAYS,
    totalSessions: 0,
    engagedSessions: 0,
    engagedSessionRate: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  const client = runQuery ? null : getClickHouseClient();
  if (!runQuery && !client) return unavailable;

  try {
    const params = {
      window_start: start.toISOString().replace('T', ' ').replace('Z', ''),
      window_end: end.toISOString().replace('T', ' ').replace('Z', ''),
    };
    const rows = runQuery
      ? await runQuery(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as SessionRow[]);
    if (!rows[0]) return unavailable;
    const totalSessions = parseCount(rows[0].total_sessions);
    const engagedSessions = parseCount(rows[0].engaged_sessions);
    if (engagedSessions > totalSessions) throw new Error('Engaged sessions exceed total sessions');
    return {
      ...unavailable,
      available: true,
      totalSessions,
      engagedSessions,
      engagedSessionRate: totalSessions > 0 ? Math.round((engagedSessions / totalSessions) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[engaged-session-rate] Query unavailable:', error);
    return unavailable;
  }
}
