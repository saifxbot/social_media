import { queryClickHouse } from '@/lib/clickhouse';

type LateArrivalRow = {
  total_events: string | number;
  late_events: string | number;
  future_timestamp_events: string | number;
} & Record<string, unknown>;

export type LateArrivingEventsMetric = {
  available: boolean;
  periodDays: 7;
  completenessHours: 24;
  totalEvents: number;
  lateEvents: number;
  lateArrivalRate: number | null;
  futureTimestampEvents: number;
  window: { start: string; end: string };
};

type RunQuery = (query: string, params: Record<string, unknown>) => Promise<LateArrivalRow[]>;

const DAY_MS = 24 * 60 * 60 * 1000;

/** Arrival is measured when ClickHouse persisted the event, not when it was queried. */
const QUERY = `
  WITH arrivals AS (
    SELECT
      toInt64(toUnixTimestamp(ingestion_time)) * 1000
        - toUnixTimestamp64Milli(timestamp) AS arrival_delay_ms
    FROM analytics.events
    WHERE ingestion_time >= {window_start:DateTime}
      AND ingestion_time < {window_end:DateTime}
  )
  SELECT
    count() AS total_events,
    countIf(arrival_delay_ms > 86400000) AS late_events,
    -- ingestion_time has second precision; a negative delay under 1s can be rounding.
    countIf(arrival_delay_ms < -1000) AS future_timestamp_events
  FROM arrivals
`;

function validCount(value: string | number): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid late-arrival event count');
  return parsed;
}

/** Fixed rolling seven-day ingestion cohort; exactly 24 hours is on time. */
export async function getLateArrivingEventsMetric(
  now: Date = new Date(),
  runQuery: RunQuery = queryClickHouse,
): Promise<LateArrivingEventsMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - 7 * DAY_MS);
  const empty: LateArrivingEventsMetric = {
    available: false,
    periodDays: 7,
    completenessHours: 24,
    totalEvents: 0,
    lateEvents: 0,
    lateArrivalRate: null,
    futureTimestampEvents: 0,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const rows = await runQuery(QUERY, {
      window_start: start.toISOString().slice(0, 19).replace('T', ' '),
      window_end: end.toISOString().slice(0, 19).replace('T', ' '),
    });
    if (rows.length !== 1) return empty;

    const totalEvents = validCount(rows[0].total_events);
    const lateEvents = validCount(rows[0].late_events);
    const futureTimestampEvents = validCount(rows[0].future_timestamp_events);
    if (lateEvents + futureTimestampEvents > totalEvents) return empty;

    return {
      ...empty,
      available: true,
      totalEvents,
      lateEvents,
      lateArrivalRate: totalEvents > 0 ? Math.round((lateEvents / totalEvents) * 10000) / 10000 : null,
      futureTimestampEvents,
    };
  } catch (error) {
    console.error('[late-arriving-events] Query unavailable:', error);
    return empty;
  }
}
