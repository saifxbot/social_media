import { queryClickHouse } from '@/lib/clickhouse';

type CompletenessRow = {
  total_events: string | number;
  complete_events: string | number;
  missing_event_name: string | number;
  missing_session_id: string | number;
  missing_device_type: string | number;
  missing_platform: string | number;
} & Record<string, unknown>;

export type RequiredFieldCompleteness = {
  available: boolean;
  periodDays: 7;
  totalEvents: number;
  completeEvents: number;
  incompleteEvents: number;
  completenessRate: number | null;
  missingFields: {
    eventName: number;
    sessionId: number;
    deviceType: number;
    platform: number;
  };
  window: { start: string; end: string };
};

type RunQuery = (query: string, params: Record<string, unknown>) => Promise<CompletenessRow[]>;

const DAY_MS = 24 * 60 * 60 * 1000;

// ClickHouse accepts only parsed, non-null timestamps. Missing source timestamps
// cannot be measured from this persisted-event cohort because those rows never land.
const QUERY = `
  SELECT
    count() AS total_events,
    countIf(
      length(trimBoth(event_name)) > 0
      AND length(trimBoth(session_id)) > 0
      AND length(trimBoth(device_type)) > 0
      AND length(trimBoth(platform)) > 0
    ) AS complete_events,
    countIf(length(trimBoth(event_name)) = 0) AS missing_event_name,
    countIf(length(trimBoth(session_id)) = 0) AS missing_session_id,
    countIf(length(trimBoth(device_type)) = 0) AS missing_device_type,
    countIf(length(trimBoth(platform)) = 0) AS missing_platform
  FROM analytics.events
  WHERE ingestion_time >= {window_start:DateTime}
    AND ingestion_time < {window_end:DateTime}
`;

function validCount(value: unknown): number {
  if (typeof value !== 'number' && (typeof value !== 'string' || value.trim() === '')) {
    throw new Error('Invalid required-field count');
  }
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid required-field count');
  return parsed;
}

/** Completeness of required fields observable on events persisted in ClickHouse. */
export async function getRequiredFieldCompleteness(
  now: Date = new Date(),
  runQuery: RunQuery = queryClickHouse,
): Promise<RequiredFieldCompleteness> {
  const end = new Date(now);
  const start = new Date(end.getTime() - 7 * DAY_MS);
  const empty: RequiredFieldCompleteness = {
    available: false,
    periodDays: 7,
    totalEvents: 0,
    completeEvents: 0,
    incompleteEvents: 0,
    completenessRate: null,
    missingFields: { eventName: 0, sessionId: 0, deviceType: 0, platform: 0 },
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const rows = await runQuery(QUERY, {
      window_start: start.toISOString().slice(0, 19).replace('T', ' '),
      window_end: end.toISOString().slice(0, 19).replace('T', ' '),
    });
    if (rows.length !== 1) return empty;

    const row = rows[0];
    const totalEvents = validCount(row.total_events);
    const completeEvents = validCount(row.complete_events);
    const missingFields = {
      eventName: validCount(row.missing_event_name),
      sessionId: validCount(row.missing_session_id),
      deviceType: validCount(row.missing_device_type),
      platform: validCount(row.missing_platform),
    };
    const incompleteEvents = totalEvents - completeEvents;
    const missingCounts = Object.values(missingFields);
    if (
      completeEvents > totalEvents ||
      missingCounts.some((count) => count > incompleteEvents) ||
      missingCounts.reduce((sum, count) => sum + count, 0) < incompleteEvents
    ) {
      return empty;
    }

    return {
      ...empty,
      available: true,
      totalEvents,
      completeEvents,
      incompleteEvents,
      completenessRate: totalEvents > 0 ? Math.round((completeEvents / totalEvents) * 10000) / 10000 : null,
      missingFields,
    };
  } catch (error) {
    console.error('[required-field-completeness] Query unavailable:', error);
    return empty;
  }
}
