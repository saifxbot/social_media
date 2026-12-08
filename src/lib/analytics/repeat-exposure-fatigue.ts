import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30 as const;
const PERIOD_MS = PERIOD_DAYS * 86_400_000;
const OUTCOME_MS = 10 * 60_000;
const METRIC_KEY = 'repeat_exposure_fatigue';
const BUCKETS = ['first', 'second', 'third', 'four_plus'] as const;
type Bucket = (typeof BUCKETS)[number];
type Cohort = 'video' | 'post';
type Row = {
  object_type: unknown;
  bucket: unknown;
  exposure_count: unknown;
  qualified_count: unknown;
  deep_count: unknown;
  social_count: unknown;
  like_count: unknown;
  comment_count: unknown;
  share_count: unknown;
};
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<Row[]>;
};

export type FatigueBucket = {
  bucket: Bucket;
  exposures: number;
  qualifiedViews: number;
  deepWatches: number;
  socialEngagements: number;
  likes: number;
  comments: number;
  shareInitiations: number;
  qualifiedViewRate: number | null;
  deepWatchRate: number | null;
  socialEngagementRate: number | null;
};

export type RepeatExposureFatigueMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  outcomeMinutes: 10;
  videoBuckets: FatigueBucket[];
  postBuckets: FatigueBucket[];
  qualifiedViewFatiguePp: number | null;
  deepWatchFatiguePp: number | null;
  socialEngagementFatiguePp: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  WITH exposures AS (
    SELECT
      JSONExtractString(properties, 'exposure_id') AS exposure_id,
      any(ifNull(user_id, '')) AS user_id,
      any(session_id) AS session_id,
      any(ifNull(content_id, '')) AS content_id,
      any(JSONExtractString(properties, 'object_type')) AS object_type,
      min(timestamp) AS exposure_at
    FROM analytics.events
    WHERE event_name = 'ContentExposed'
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {window_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND notEmpty(ifNull(content_id, ''))
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'exposure_id'))
      AND JSONExtractString(properties, 'object_type') IN ('video', 'post')
      AND JSONExtractString(properties, 'content_source') = 'homepage_feed'
      AND JSONExtractUInt(properties, 'metric_version') = 1
      AND JSONExtractUInt(properties, 'visible_ms') >= 1000
      AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
    GROUP BY exposure_id
    HAVING uniqExact(ifNull(user_id, '')) = 1
       AND uniqExact(session_id) = 1
       AND uniqExact(ifNull(content_id, '')) = 1
       AND uniqExact(JSONExtractString(properties, 'object_type')) = 1
  ), ordered AS (
    SELECT *, row_number() OVER (
      PARTITION BY user_id, object_type, content_id ORDER BY exposure_at, exposure_id
    ) AS exposure_number
    FROM exposures
  ), outcomes AS (
    SELECT
      event_name,
      JSONExtractString(properties, 'exposure_id') AS exposure_id,
      ifNull(user_id, '') AS user_id,
      session_id,
      ifNull(content_id, '') AS content_id,
      timestamp
    FROM analytics.events
    WHERE event_name IN (
      'QualifiedView', 'QualifiedWatchTime', 'LikeAdded', 'CommentSubmitted', 'ShareInitiated'
    )
      AND platform = 'web'
      AND timestamp >= {window_start:DateTime64(3, 'UTC')}
      AND timestamp < {outcome_end:DateTime64(3, 'UTC')}
      AND notEmpty(ifNull(user_id, ''))
      AND notEmpty(session_id)
      AND notEmpty(ifNull(content_id, ''))
      AND isValidJSON(properties)
      AND notEmpty(JSONExtractString(properties, 'exposure_id'))
      AND JSONExtractString(properties, 'content_source') = 'homepage_feed'
      AND (
        (
          event_name = 'QualifiedView'
          AND notEmpty(JSONExtractString(properties, 'playback_id'))
          AND JSONExtractUInt(properties, 'metric_version') = 1
          AND JSONExtractUInt(properties, 'active_watch_ms') >= 3000
          AND JSONExtractUInt(properties, 'required_watch_ms') >= 3000
          AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
        )
        OR (
          event_name = 'QualifiedWatchTime'
          AND notEmpty(JSONExtractString(properties, 'playback_id'))
          AND JSONExtractUInt(properties, 'metric_version') = 1
          AND JSONExtractUInt(properties, 'active_watch_ms') >= 10000
          AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
        )
        OR (
          event_name IN ('LikeAdded', 'CommentSubmitted', 'ShareInitiated')
          AND JSONExtractString(properties, 'object_type') = 'post'
        )
      )
  ), matched AS (
    SELECT
      ordered.object_type AS object_type,
      ordered.exposure_number AS exposure_number,
      ordered.exposure_id AS exposure_id,
      countIf(outcomes.event_name = 'QualifiedView'
        AND ordered.object_type = 'video'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS qualified,
      countIf(outcomes.event_name = 'QualifiedWatchTime'
        AND ordered.object_type = 'video'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS deep,
      countIf(outcomes.event_name IN ('LikeAdded', 'CommentSubmitted', 'ShareInitiated')
        AND ordered.object_type = 'post'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS social,
      countIf(outcomes.event_name = 'LikeAdded'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS liked,
      countIf(outcomes.event_name = 'CommentSubmitted'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS commented,
      countIf(outcomes.event_name = 'ShareInitiated'
        AND outcomes.timestamp >= ordered.exposure_at
        AND outcomes.timestamp <= ordered.exposure_at + INTERVAL 10 MINUTE) > 0 AS shared
    FROM ordered
    LEFT JOIN outcomes ON ordered.exposure_id = outcomes.exposure_id
      AND ordered.user_id = outcomes.user_id
      AND ordered.session_id = outcomes.session_id
      AND ordered.content_id = outcomes.content_id
    GROUP BY ordered.object_type, ordered.exposure_number, ordered.exposure_id
  )
  SELECT
    object_type,
    multiIf(exposure_number = 1, 'first', exposure_number = 2, 'second',
      exposure_number = 3, 'third', 'four_plus') AS bucket,
    count() AS exposure_count,
    sum(qualified) AS qualified_count,
    sum(deep) AS deep_count,
    sum(social) AS social_count,
    sum(liked) AS like_count,
    sum(commented) AS comment_count,
    sum(shared) AS share_count
  FROM matched
  GROUP BY object_type, bucket
`;

function count(value: unknown): number {
  if (value === null || value === undefined || value === '') throw new Error('Missing exposure count');
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid exposure count');
  return parsed;
}

function rate(numerator: number, denominator: number): number | null {
  return denominator ? Math.round((numerator / denominator) * 10000) / 10000 : null;
}

function gap(first: number | null, repeat: number | null): number | null {
  return first === null || repeat === null ? null : Math.round((first - repeat) * 10000) / 100;
}

function emptyBuckets(): FatigueBucket[] {
  return BUCKETS.map((bucket) => ({
    bucket,
    exposures: 0,
    qualifiedViews: 0,
    deepWatches: 0,
    socialEngagements: 0,
    likes: 0,
    comments: 0,
    shareInitiations: 0,
    qualifiedViewRate: null,
    deepWatchRate: null,
    socialEngagementRate: null,
  }));
}

/** Descriptive 1st-versus-4th+ engagement-rate gaps for signed-in home-feed content. */
export async function getRepeatExposureFatigueMetric(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<RepeatExposureFatigueMetric> {
  const validNow = now instanceof Date && Number.isFinite(now.getTime());
  const end = new Date((validNow ? now.getTime() : Date.now()) - OUTCOME_MS);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: RepeatExposureFatigueMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    outcomeMinutes: 10,
    videoBuckets: emptyBuckets(),
    postBuckets: emptyBuckets(),
    qualifiedViewFatiguePp: null,
    deepWatchFatiguePp: null,
    socialEngagementFatiguePp: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };
  try {
    if (!validNow) throw new Error('Invalid reporting time');
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = ${METRIC_KEY}
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > now) {
      throw new Error('Invalid repeat-exposure tracking start');
    }
    const effectiveStart = new Date(Math.max(start.getTime(), trackingStart.getTime()));
    const base = {
      ...empty,
      partialCoverage: effectiveStart > start,
      trackingStartedAt: trackingStart.toISOString(),
      window: { start: effectiveStart.toISOString(), end: end.toISOString() },
    };
    if (effectiveStart >= end) return { ...base, status: 'collecting' };
    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...base, status: 'unavailable' };
    const format = (date: Date) => date.toISOString().replace('T', ' ').replace('Z', '');
    const params = {
      window_start: format(effectiveStart),
      window_end: format(end),
      outcome_end: format(now),
    };
    const rows = dependencies.runQuery
      ? await dependencies.runQuery(QUERY, params)
      : ((await (await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })).json()) as Row[]);
    if (rows.length > BUCKETS.length * 2) throw new Error('Too many exposure buckets');
    const counts = new Map<
      string,
      Omit<FatigueBucket, 'bucket' | 'qualifiedViewRate' | 'deepWatchRate' | 'socialEngagementRate'>
    >();
    for (const row of rows) {
      if ((row.object_type !== 'video' && row.object_type !== 'post') || !BUCKETS.includes(row.bucket as Bucket))
        throw new Error('Invalid exposure cohort');
      const key = `${row.object_type}:${row.bucket}`;
      if (counts.has(key)) throw new Error('Duplicated exposure bucket');
      const parsed = {
        exposures: count(row.exposure_count),
        qualifiedViews: count(row.qualified_count),
        deepWatches: count(row.deep_count),
        socialEngagements: count(row.social_count),
        likes: count(row.like_count),
        comments: count(row.comment_count),
        shareInitiations: count(row.share_count),
      };
      if (
        parsed.exposures === 0 ||
        Object.entries(parsed).some(([name, value]) => name !== 'exposures' && value > parsed.exposures) ||
        (row.object_type === 'video' &&
          (parsed.socialEngagements || parsed.likes || parsed.comments || parsed.shareInitiations)) ||
        (row.object_type === 'post' && (parsed.qualifiedViews || parsed.deepWatches)) ||
        parsed.socialEngagements < Math.max(parsed.likes, parsed.comments, parsed.shareInitiations) ||
        parsed.socialEngagements > parsed.likes + parsed.comments + parsed.shareInitiations
      )
        throw new Error('Inconsistent exposure bucket');
      counts.set(key, parsed);
    }
    const build = (cohort: Cohort): FatigueBucket[] =>
      BUCKETS.map((bucket) => {
        const parsed = counts.get(`${cohort}:${bucket}`) ?? {
          exposures: 0,
          qualifiedViews: 0,
          deepWatches: 0,
          socialEngagements: 0,
          likes: 0,
          comments: 0,
          shareInitiations: 0,
        };
        return {
          bucket,
          ...parsed,
          qualifiedViewRate: rate(parsed.qualifiedViews, parsed.exposures),
          deepWatchRate: rate(parsed.deepWatches, parsed.exposures),
          socialEngagementRate: rate(parsed.socialEngagements, parsed.exposures),
        };
      });
    const videoBuckets = build('video');
    const postBuckets = build('post');
    for (const buckets of [videoBuckets, postBuckets]) {
      if (
        buckets[1].exposures > buckets[0].exposures ||
        buckets[2].exposures > buckets[1].exposures ||
        (buckets[3].exposures > 0 && buckets[2].exposures === 0)
      )
        throw new Error('Inconsistent exposure sequence');
    }
    return {
      ...base,
      available: true,
      status: 'ready',
      videoBuckets,
      postBuckets,
      qualifiedViewFatiguePp: gap(videoBuckets[0].qualifiedViewRate, videoBuckets[3].qualifiedViewRate),
      deepWatchFatiguePp: gap(videoBuckets[0].deepWatchRate, videoBuckets[3].deepWatchRate),
      socialEngagementFatiguePp: gap(postBuckets[0].socialEngagementRate, postBuckets[3].socialEngagementRate),
    };
  } catch (error) {
    console.error('[repeat-exposure-fatigue] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
