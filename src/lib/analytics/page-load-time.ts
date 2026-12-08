import { queryClickHouse } from '@/lib/clickhouse';

type Percentiles = { sampleCount: number; p75Ms: number | null; p95Ms: number | null };

export type PageLoadTimeMetric = {
  available: boolean;
  periodDays: 30;
  measure: 'LCP';
  social: Percentiles;
  admin: Percentiles;
};

type Row = {
  social_samples: string | number;
  social_p75_ms: string | number | null;
  social_p95_ms: string | number | null;
  admin_samples: string | number;
  admin_p75_ms: string | number | null;
  admin_p95_ms: string | number | null;
};

const empty: Percentiles = { sampleCount: 0, p75Ms: null, p95Ms: null };
const unavailable: PageLoadTimeMetric = {
  available: false,
  periodDays: 30,
  measure: 'LCP',
  social: empty,
  admin: empty,
};

function parsePercentiles(
  countValue: Row['social_samples'],
  p75Value: Row['social_p75_ms'],
  p95Value: Row['social_p95_ms'],
): Percentiles | null {
  const sampleCount = Number(countValue);
  if (!Number.isSafeInteger(sampleCount) || sampleCount < 0) return null;
  if (sampleCount === 0) return { ...empty };
  if (p75Value === null || p95Value === null) return null;

  const p75Ms = Number(p75Value);
  const p95Ms = Number(p95Value);
  if (!Number.isFinite(p75Ms) || !Number.isFinite(p95Ms) || p75Ms <= 0 || p95Ms < p75Ms) return null;
  return { sampleCount, p75Ms, p95Ms };
}

/** p75/p95 of final recorded LCP per initial browser page load, split by surface. */
export async function getPageLoadTimeMetric(): Promise<PageLoadTimeMetric> {
  try {
    const rows = await queryClickHouse<Row>(`
      SELECT
        countIf(surface = 'social') AS social_samples,
        quantileExactIf(0.75)(lcp_ms, surface = 'social') AS social_p75_ms,
        quantileExactIf(0.95)(lcp_ms, surface = 'social') AS social_p95_ms,
        countIf(surface = 'admin') AS admin_samples,
        quantileExactIf(0.75)(lcp_ms, surface = 'admin') AS admin_p75_ms,
        quantileExactIf(0.95)(lcp_ms, surface = 'admin') AS admin_p95_ms
      FROM (
        SELECT
          surface,
          metric_id,
          max(lcp_ms) AS lcp_ms
        FROM (
          SELECT
            JSONExtractString(properties, 'surface') AS surface,
            JSONExtractString(properties, 'metric_id') AS metric_id,
            JSONExtractUInt(properties, 'lcp_ms') AS lcp_ms
          FROM analytics.events
          WHERE event_name = 'PageLoadLCP'
            AND platform = 'web'
            AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
            AND timestamp < now64(3, 'UTC')
            AND isValidJSON(properties)
            AND JSONExtractUInt(properties, 'metric_version') = 1
            AND JSONExtractString(properties, 'surface') IN ('social', 'admin')
            AND JSONExtractString(properties, 'metric_id') != ''
            AND JSONExtractUInt(properties, 'lcp_ms') > 0
            AND JSONExtractUInt(properties, 'lcp_ms') <= 300000
        )
        GROUP BY surface, metric_id
      )
    `);
    if (rows.length !== 1) return unavailable;

    const social = parsePercentiles(rows[0].social_samples, rows[0].social_p75_ms, rows[0].social_p95_ms);
    const admin = parsePercentiles(rows[0].admin_samples, rows[0].admin_p75_ms, rows[0].admin_p95_ms);
    if (!social || !admin) return unavailable;
    return { available: true, periodDays: 30, measure: 'LCP', social, admin };
  } catch (error) {
    console.error('[page-load-time] Query unavailable:', error);
    return unavailable;
  }
}
