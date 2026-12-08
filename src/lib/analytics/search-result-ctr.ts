import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30 as const;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type Row = { result_impressions: string | number; clicked_results: string | number };
type RunQuery = (query: string, params: Record<string, unknown>) => Promise<Row[]>;

export type SearchResultCtrMetric = {
  available: boolean;
  periodDays: 30;
  resultImpressions: number;
  clickedResults: number;
  clickThroughRate: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH result_events AS (
    SELECT
      event_name,
      timestamp,
      JSONExtractString(properties, 'search_id') AS search_id,
      JSONExtractString(properties, 'result_type') AS result_type,
      JSONExtractString(properties, 'result_content_id') AS result_content_id
    FROM analytics.events
    WHERE event_name IN ('SearchResultImpression', 'SearchResultClicked')
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND isValidJSON(properties)
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND JSONExtractString(properties, 'context') IN ('channels_page', 'feed_channels_page')
      AND notEmpty(JSONExtractString(properties, 'search_id'))
      AND JSONExtractString(properties, 'result_type') IN ('channel', 'video')
      AND notEmpty(JSONExtractString(properties, 'result_content_id'))
  ), result_pairs AS (
    SELECT
      search_id,
      result_type,
      result_content_id,
      countIf(event_name = 'SearchResultImpression') AS impressions,
      countIf(event_name = 'SearchResultClicked') AS clicks,
      minIf(timestamp, event_name = 'SearchResultImpression') AS first_impression_at,
      minIf(timestamp, event_name = 'SearchResultClicked') AS first_click_at
    FROM result_events
    GROUP BY search_id, result_type, result_content_id
  )
  SELECT
    countIf(impressions > 0) AS result_impressions,
    countIf(impressions > 0 AND clicks > 0 AND first_click_at >= first_impression_at) AS clicked_results
  FROM result_pairs
`;

function count(value: string | number | undefined): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid search result count');
  return parsed;
}

/** One rendered result per search, regardless of duplicate events or repeat clicks. */
export async function getSearchResultCtrMetric(
  now: Date = new Date(),
  runQuery?: RunQuery,
): Promise<SearchResultCtrMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const unavailable: SearchResultCtrMetric = {
    available: false,
    periodDays: PERIOD_DAYS,
    resultImpressions: 0,
    clickedResults: 0,
    clickThroughRate: null,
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
      : ((await (await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })).json()) as Row[]);
    if (!rows[0]) return unavailable;
    const resultImpressions = count(rows[0].result_impressions);
    const clickedResults = count(rows[0].clicked_results);
    if (clickedResults > resultImpressions) throw new Error('Search clicks exceed result impressions');
    return {
      ...unavailable,
      available: true,
      resultImpressions,
      clickedResults,
      clickThroughRate:
        resultImpressions === 0 ? null : Math.round((clickedResults / resultImpressions) * 10000) / 10000,
    };
  } catch (error) {
    console.error('[search-result-ctr] Query unavailable:', error);
    return unavailable;
  }
}
