import { queryClickHouse } from '@/lib/clickhouse';

export type QualifiedViewsMetric = {
  available: boolean;
  periodDays: 30;
  qualifiedViews: number;
};

type Row = { qualified_views: string | number } & Record<string, unknown>;

/** Count playback IDs, not event rows: Kafka/ClickHouse retries cannot inflate views. */
export async function getQualifiedViewsMetric(): Promise<QualifiedViewsMetric> {
  const rows = await queryClickHouse<Row>(`
    SELECT uniqExact(JSONExtractString(properties, 'playback_id')) AS qualified_views
    FROM analytics.events
    WHERE event_name = 'QualifiedView'
      AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
      AND timestamp < now64(3, 'UTC')
      AND content_id IS NOT NULL
      AND content_id != ''
      AND isValidJSON(properties)
      AND JSONExtractString(properties, 'playback_id') != ''
      AND JSONExtractUInt(properties, 'metric_version') = 1
  `);
  if (rows.length !== 1) return { available: false, periodDays: 30, qualifiedViews: 0 };
  const qualifiedViews = Number(rows[0].qualified_views);
  if (!Number.isSafeInteger(qualifiedViews) || qualifiedViews < 0) {
    return { available: false, periodDays: 30, qualifiedViews: 0 };
  }
  return { available: true, periodDays: 30, qualifiedViews };
}
