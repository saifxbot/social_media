import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type SearchRow = {
  total_searches: string | number;
  zero_result_searches: string | number;
};

export type ZeroResultSearchMetric = {
  available: boolean;
  periodDays: 30;
  totalSearches: number;
  zeroResultSearches: number;
  zeroResultRate: number | null;
  window: { start: string; end: string };
};

type RunQuery = (query: string, params: Record<string, unknown>) => Promise<SearchRow[]>;

const QUERY = `
  SELECT
    uniqExact(event_id) AS total_searches,
    uniqExactIf(event_id, JSONExtractInt(properties, 'result_count') = 0) AS zero_result_searches
  FROM analytics.events
  WHERE event_name = 'SearchPerformed'
    AND timestamp >= {window_start:DateTime64(3, 'UTC')}
    AND timestamp < {window_end:DateTime64(3, 'UTC')}
    AND isValidJSON(properties)
    AND JSONExtractString(properties, 'context') IN ('channels_page', 'feed_channels_page')
    AND match(JSONExtractRaw(properties, 'result_count'), '^[0-9]+$')
`;

function parseCount(value: string | number | undefined): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid search event count');
  return count;
}

/** Search requests, not result impressions, are the denominator. */
export async function getZeroResultSearchMetric(
  now: Date = new Date(),
  runQuery?: RunQuery,
): Promise<ZeroResultSearchMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const unavailable: ZeroResultSearchMetric = {
    available: false,
    periodDays: PERIOD_DAYS,
    totalSearches: 0,
    zeroResultSearches: 0,
    zeroResultRate: null,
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
        ).json()) as SearchRow[]);
    if (!rows[0]) return unavailable;
    const totalSearches = parseCount(rows[0].total_searches);
    const zeroResultSearches = parseCount(rows[0].zero_result_searches);
    if (zeroResultSearches > totalSearches) throw new Error('Zero-result searches exceed total searches');

    return {
      ...unavailable,
      available: true,
      totalSearches,
      zeroResultSearches,
      zeroResultRate: totalSearches > 0 ? Math.round((zeroResultSearches / totalSearches) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[zero-result-search] Query unavailable:', error);
    return unavailable;
  }
}
