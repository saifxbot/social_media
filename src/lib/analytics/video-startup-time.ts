import { queryClickHouse } from '@/lib/clickhouse';

export type VideoStartupTimeMetric = {
  available: boolean;
  periodDays: 30;
  sampleCount: number;
  p50Ms: number | null;
  p95Ms: number | null;
};

type Row = { sample_count: string | number; p50_ms: string | number | null; p95_ms: string | number | null };

const unavailable: VideoStartupTimeMetric = {
  available: false,
  periodDays: 30,
  sampleCount: 0,
  p50Ms: null,
  p95Ms: null,
};

/** Successful first-frame renderings only; deduplicated by playback ID before percentiles. */
export async function getVideoStartupTimeMetric(): Promise<VideoStartupTimeMetric> {
  try {
    const rows = await queryClickHouse<Row>(`
      SELECT
        count() AS sample_count,
        quantileExact(0.5)(startup_ms) AS p50_ms,
        quantileExact(0.95)(startup_ms) AS p95_ms
      FROM (
        SELECT
          JSONExtractString(properties, 'playback_id') AS playback_id,
          min(JSONExtractFloat(properties, 'startup_ms')) AS startup_ms
        FROM analytics.events
        WHERE event_name = 'VideoFirstFrameRendered'
          AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
          AND timestamp < now64(3, 'UTC')
          AND content_id IS NOT NULL
          AND content_id != ''
          AND isValidJSON(properties)
          AND JSONExtractString(properties, 'playback_id') != ''
          AND JSONExtractUInt(properties, 'metric_version') = 1
          AND JSONExtractString(properties, 'timing_start') = 'play_event'
          AND isFinite(JSONExtractFloat(properties, 'startup_ms'))
          AND JSONExtractFloat(properties, 'startup_ms') >= 0
        GROUP BY playback_id
      )
    `);
    if (rows.length !== 1) return unavailable;

    const sampleCount = Number(rows[0].sample_count);
    if (!Number.isSafeInteger(sampleCount) || sampleCount < 0) return unavailable;
    if (sampleCount === 0) return { available: true, periodDays: 30, sampleCount, p50Ms: null, p95Ms: null };
    if (rows[0].p50_ms === null || rows[0].p95_ms === null) return unavailable;

    const p50Ms = Number(rows[0].p50_ms);
    const p95Ms = Number(rows[0].p95_ms);
    if (!Number.isFinite(p50Ms) || !Number.isFinite(p95Ms) || p50Ms < 0 || p95Ms < p50Ms) return unavailable;

    return { available: true, periodDays: 30, sampleCount, p50Ms, p95Ms };
  } catch (error) {
    console.error('[video-startup-time] Query unavailable:', error);
    return unavailable;
  }
}
