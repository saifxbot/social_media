import { getClickHouseClient } from '@/lib/clickhouse';

type PipelineRow = {
  total_events: string | number;
  unknown_identity_events: string | number;
  missing_session_events: string | number;
  client_events: string | number;
  latency_samples: string | number;
  clock_skew_events: string | number;
  latency_p50_ms: string | number | null;
  latency_p95_ms: string | number | null;
};

export type EventPipelineHealth = {
  available: boolean;
  periodDays: 7;
  totalEvents: number;
  unknownIdentityEvents: number;
  unknownIdentityRate: number | null;
  missingSessionEvents: number;
  clientEvents: number;
  latencySamples: number;
  clockSkewEvents: number;
  latencyP50Ms: number | null;
  latencyP95Ms: number | null;
  window: { start: string; end: string };
};

type RunQuery = (query: string, params: Record<string, unknown>) => Promise<PipelineRow[]>;

const QUERY = `
  WITH sampled AS (
    SELECT
      user_id,
      anonymous_id,
      session_id,
      toUnixTimestamp64Milli(ingestion_time_ms)
        - toUnixTimestamp64Milli(timestamp) AS latency_ms
    FROM analytics.events
    WHERE ingestion_time >= {window_start:DateTime}
      AND ingestion_time < {window_end:DateTime}
  )
  SELECT
    count() AS total_events,
    countIf(
      (ifNull(user_id, '') = '' AND ifNull(anonymous_id, '') = '')
      OR session_id = ''
    ) AS unknown_identity_events,
    countIf(session_id = '') AS missing_session_events,
    countIf(ifNull(anonymous_id, '') != '') AS client_events,
    countIf(ifNull(anonymous_id, '') != '' AND latency_ms >= 0) AS latency_samples,
    countIf(ifNull(anonymous_id, '') != '' AND latency_ms < 0) AS clock_skew_events,
    quantileExactIf(0.5)(latency_ms, ifNull(anonymous_id, '') != '' AND latency_ms >= 0) AS latency_p50_ms,
    quantileExactIf(0.95)(latency_ms, ifNull(anonymous_id, '') != '' AND latency_ms >= 0) AS latency_p95_ms
  FROM sampled
`;

function count(value: string | number | undefined): number {
  const n = Number(value);
  if (!Number.isSafeInteger(n) || n < 0) throw new Error('Invalid pipeline event count');
  return n;
}

function latency(value: string | number | null | undefined): number | null {
  if (value == null) return null;
  const n = Number(value);
  return Number.isFinite(n) && n >= 0 ? Math.round(n) : null;
}

export async function getEventPipelineHealth(
  now: Date = new Date(),
  runQuery?: RunQuery,
): Promise<EventPipelineHealth> {
  const end = new Date(now);
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const empty: EventPipelineHealth = {
    available: false,
    periodDays: 7,
    totalEvents: 0,
    unknownIdentityEvents: 0,
    unknownIdentityRate: null,
    missingSessionEvents: 0,
    clientEvents: 0,
    latencySamples: 0,
    clockSkewEvents: 0,
    latencyP50Ms: null,
    latencyP95Ms: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  const client = runQuery ? null : getClickHouseClient();
  if (!runQuery && !client) return empty;

  try {
    const params = {
      window_start: start.toISOString().slice(0, 19).replace('T', ' '),
      window_end: end.toISOString().slice(0, 19).replace('T', ' '),
    };
    const rows = runQuery
      ? await runQuery(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as PipelineRow[]);
    const row = rows[0];
    if (!row) return empty;

    const totalEvents = count(row.total_events);
    const unknownIdentityEvents = count(row.unknown_identity_events);
    const missingSessionEvents = count(row.missing_session_events);
    const clientEvents = count(row.client_events);
    const latencySamples = count(row.latency_samples);
    const clockSkewEvents = count(row.clock_skew_events);
    if (
      unknownIdentityEvents > totalEvents ||
      missingSessionEvents > totalEvents ||
      clientEvents > totalEvents ||
      latencySamples + clockSkewEvents > clientEvents
    ) {
      throw new Error('Inconsistent pipeline event counts');
    }

    const latencyP50Ms = latencySamples > 0 ? latency(row.latency_p50_ms) : null;
    const latencyP95Ms = latencySamples > 0 ? latency(row.latency_p95_ms) : null;
    if (latencySamples > 0 && (latencyP50Ms == null || latencyP95Ms == null || latencyP95Ms < latencyP50Ms)) {
      throw new Error('Invalid pipeline latency quantiles');
    }

    return {
      ...empty,
      available: true,
      totalEvents,
      unknownIdentityEvents,
      unknownIdentityRate: totalEvents > 0 ? Math.round((unknownIdentityEvents / totalEvents) * 10000) / 10000 : null,
      missingSessionEvents,
      clientEvents,
      latencySamples,
      clockSkewEvents,
      latencyP50Ms,
      latencyP95Ms,
    };
  } catch (error) {
    console.error('[event-pipeline-health] Query unavailable:', error);
    return empty;
  }
}
