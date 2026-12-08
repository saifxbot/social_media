import { queryClickHouse } from '@/lib/clickhouse';

export type VideoRebufferRatioMetric = {
  available: boolean;
  periodDays: 30;
  sampleCount: number;
  playbackMs: number;
  rebufferMs: number;
  rebufferRatio: number | null;
};

type Row = {
  sample_count: string | number;
  playback_ms: string | number;
  rebuffer_ms: string | number;
};

const unavailable: VideoRebufferRatioMetric = {
  available: false,
  periodDays: 30,
  sampleCount: 0,
  playbackMs: 0,
  rebufferMs: 0,
  rebufferRatio: null,
};

/** Weighted platform ratio from the latest cumulative snapshot per playback ID. */
export async function getVideoRebufferRatioMetric(): Promise<VideoRebufferRatioMetric> {
  try {
    const rows = await queryClickHouse<Row>(`
      SELECT
        count() AS sample_count,
        sum(playback_ms) AS playback_ms,
        sum(rebuffer_ms) AS rebuffer_ms
      FROM (
        SELECT
          playback_id,
          tupleElement(argMax(tuple(playback_ms, rebuffer_ms), snapshot_seq), 1) AS playback_ms,
          tupleElement(argMax(tuple(playback_ms, rebuffer_ms), snapshot_seq), 2) AS rebuffer_ms
        FROM (
          SELECT
            JSONExtractString(properties, 'playback_id') AS playback_id,
            JSONExtractUInt(properties, 'playback_ms') AS playback_ms,
            JSONExtractUInt(properties, 'rebuffer_ms') AS rebuffer_ms,
            JSONExtractUInt(properties, 'snapshot_seq') AS snapshot_seq
          FROM analytics.events
          WHERE event_name = 'VideoPlaybackQualitySample'
            AND platform = 'web'
            AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
            AND timestamp < now64(3, 'UTC')
            AND content_id IS NOT NULL
            AND content_id != ''
            AND isValidJSON(properties)
            AND JSONHas(properties, 'playback_ms')
            AND JSONHas(properties, 'rebuffer_ms')
            AND JSONExtractString(properties, 'playback_id') != ''
            AND JSONExtractUInt(properties, 'metric_version') = 1
            AND JSONExtractUInt(properties, 'snapshot_seq') > 0
            AND JSONExtractUInt(properties, 'playback_ms') + JSONExtractUInt(properties, 'rebuffer_ms') > 0
        )
        GROUP BY playback_id
      )
    `);
    if (rows.length !== 1) return unavailable;

    const sampleCount = Number(rows[0].sample_count);
    const playbackMs = Number(rows[0].playback_ms);
    const rebufferMs = Number(rows[0].rebuffer_ms);
    if (
      !Number.isSafeInteger(sampleCount) ||
      !Number.isSafeInteger(playbackMs) ||
      !Number.isSafeInteger(rebufferMs) ||
      sampleCount < 0 ||
      playbackMs < 0 ||
      rebufferMs < 0 ||
      !Number.isSafeInteger(playbackMs + rebufferMs) ||
      (sampleCount === 0 && (playbackMs !== 0 || rebufferMs !== 0)) ||
      (sampleCount > 0 && playbackMs + rebufferMs === 0)
    ) {
      return unavailable;
    }

    return {
      available: true,
      periodDays: 30,
      sampleCount,
      playbackMs,
      rebufferMs,
      rebufferRatio: sampleCount === 0 ? null : Math.round((rebufferMs / (playbackMs + rebufferMs)) * 10000) / 10000,
    };
  } catch (error) {
    console.error('[video-rebuffer-ratio] Query unavailable:', error);
    return unavailable;
  }
}
