import { queryClickHouse } from '@/lib/clickhouse';

type DuplicateEventRow = {
  total_events: string | number;
  duplicate_events: string | number;
} & Record<string, unknown>;

export type DuplicateEventRate = {
  available: boolean;
  periodDays: 7;
  totalEvents: number;
  duplicateEvents: number;
  duplicateRate: number | null;
  window: { start: string; end: string };
};

type RunQuery = (query: string, params: Record<string, unknown>) => Promise<DuplicateEventRow[]>;

const DAY_MS = 24 * 60 * 60 * 1000;

// Extra rows with an already-seen event_id count as duplicates within this ingestion window.
const QUERY = `
  SELECT
    count() AS total_events,
    count() - uniqExact(event_id) AS duplicate_events
  FROM analytics.events
  WHERE ingestion_time >= {window_start:DateTime}
    AND ingestion_time < {window_end:DateTime}
`;

function validCount(value: unknown): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    throw new Error('Invalid duplicate-event count');
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid duplicate-event count');
  return parsed;
}

/** An ingestion-cohort rate; duplicates whose first copy predates the window are not counted. */
export async function getDuplicateEventRate(
  now: Date = new Date(),
  runQuery: RunQuery = queryClickHouse,
): Promise<DuplicateEventRate> {
  const end = new Date(now);
  const start = new Date(end.getTime() - 7 * DAY_MS);
  const empty: DuplicateEventRate = {
    available: false,
    periodDays: 7,
    totalEvents: 0,
    duplicateEvents: 0,
    duplicateRate: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const rows = await runQuery(QUERY, {
      window_start: start.toISOString().slice(0, 19).replace('T', ' '),
      window_end: end.toISOString().slice(0, 19).replace('T', ' '),
    });
    if (rows.length !== 1) return empty;

    const totalEvents = validCount(rows[0].total_events);
    const duplicateEvents = validCount(rows[0].duplicate_events);
    if (duplicateEvents > totalEvents) return empty;

    return {
      ...empty,
      available: true,
      totalEvents,
      duplicateEvents,
      duplicateRate: totalEvents > 0 ? Math.round((duplicateEvents / totalEvents) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[duplicate-event-rate] Query unavailable:', error);
    return empty;
  }
}
