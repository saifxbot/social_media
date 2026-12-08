import { queryClickHouse } from '@/lib/clickhouse';

export const VIDEO_BEHAVIOR_PERIOD_DAYS = 30;

export const COMPLETION_BUCKETS = ['0-24%', '25-49%', '50-74%', '75-99%', '100%'] as const;

export type CompletionBucket = (typeof COMPLETION_BUCKETS)[number];

export interface CompletionDistributionItem {
  bucket: CompletionBucket;
  count: number;
  rate: number;
}

export interface VideoBehaviorMetrics {
  available: boolean;
  periodDays: number;
  eligiblePlays: number;
  rewatchedPlays: number;
  rewatchRate: number | null;
  completionDistribution: CompletionDistributionItem[];
}

interface VideoBehaviorRow extends Record<string, unknown> {
  eligible_plays: string | number;
  rewatched_plays: string | number;
  completion_0_24: string | number;
  completion_25_49: string | number;
  completion_50_74: string | number;
  completion_75_99: string | number;
  completion_100: string | number;
}

const EMPTY_DISTRIBUTION: CompletionDistributionItem[] = COMPLETION_BUCKETS.map((bucket) => ({
  bucket,
  count: 0,
  rate: 0,
}));

function toCount(value: string | number | undefined): number {
  const parsed = Number(value ?? 0);
  return Number.isFinite(parsed) && parsed >= 0 ? Math.trunc(parsed) : 0;
}

function toRate(count: number, denominator: number): number {
  if (denominator <= 0) return 0;
  return Math.round((count / denominator) * 10_000) / 10_000;
}

/**
 * A playback context is the best stable unit available in the current event
 * contract: one session_id + content_id pair. A future playback_id can replace
 * this key without changing the API response shape.
 */
export async function getVideoBehaviorMetrics(): Promise<VideoBehaviorMetrics> {
  const rows = await queryClickHouse<VideoBehaviorRow>(`
    WITH
      play_starts AS (
        SELECT session_id, content_id
        FROM analytics.events
        WHERE event_name = 'VideoPlayStarted'
          AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
          AND timestamp < now64(3, 'UTC')
          AND session_id != ''
          AND content_id IS NOT NULL
          AND content_id != ''
        GROUP BY session_id, content_id
      ),
      progress AS (
        SELECT
          session_id,
          content_id,
          max(JSONExtractUInt(properties, 'milestone')) AS max_milestone
        FROM analytics.events
        WHERE event_name = 'VideoProgressReached'
          AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
          AND timestamp < now64(3, 'UTC')
          AND session_id != ''
          AND content_id IS NOT NULL
          AND content_id != ''
          AND isValidJSON(properties)
        GROUP BY session_id, content_id
      ),
      rewatches AS (
        SELECT session_id, content_id, 1 AS has_rewatch
        FROM analytics.events
        WHERE event_name = 'VideoRewatched'
          AND timestamp >= now64(3, 'UTC') - INTERVAL 30 DAY
          AND timestamp < now64(3, 'UTC')
          AND session_id != ''
          AND content_id IS NOT NULL
          AND content_id != ''
        GROUP BY session_id, content_id
      )
    SELECT
      count() AS eligible_plays,
      countIf(r.has_rewatch = 1) AS rewatched_plays,
      countIf(coalesce(p.max_milestone, 0) < 25) AS completion_0_24,
      countIf(coalesce(p.max_milestone, 0) >= 25 AND coalesce(p.max_milestone, 0) < 50) AS completion_25_49,
      countIf(coalesce(p.max_milestone, 0) >= 50 AND coalesce(p.max_milestone, 0) < 75) AS completion_50_74,
      countIf(coalesce(p.max_milestone, 0) >= 75 AND coalesce(p.max_milestone, 0) < 100) AS completion_75_99,
      countIf(coalesce(p.max_milestone, 0) >= 100) AS completion_100
    FROM play_starts AS s
    LEFT JOIN progress AS p
      ON s.session_id = p.session_id AND s.content_id = p.content_id
    LEFT JOIN rewatches AS r
      ON s.session_id = r.session_id AND s.content_id = r.content_id
  `);

  const row = rows[0];
  if (!row) {
    return {
      available: false,
      periodDays: VIDEO_BEHAVIOR_PERIOD_DAYS,
      eligiblePlays: 0,
      rewatchedPlays: 0,
      rewatchRate: null,
      completionDistribution: EMPTY_DISTRIBUTION.map((item) => ({ ...item })),
    };
  }

  const eligiblePlays = toCount(row.eligible_plays);
  const rewatchedPlays = Math.min(toCount(row.rewatched_plays), eligiblePlays);
  const counts = [
    toCount(row.completion_0_24),
    toCount(row.completion_25_49),
    toCount(row.completion_50_74),
    toCount(row.completion_75_99),
    toCount(row.completion_100),
  ];

  return {
    available: true,
    periodDays: VIDEO_BEHAVIOR_PERIOD_DAYS,
    eligiblePlays,
    rewatchedPlays,
    rewatchRate: eligiblePlays > 0 ? toRate(rewatchedPlays, eligiblePlays) : null,
    completionDistribution: COMPLETION_BUCKETS.map((bucket, index) => ({
      bucket,
      count: counts[index],
      rate: toRate(counts[index], eligiblePlays),
    })),
  };
}
