import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const DAY_MS = 86_400_000;
const COHORT_DAYS = 30 as const;
const FOLLOW_DAYS = 7 as const;
const KEY = 'follower_conversion_rate';

type Counts = { eligible_pairs: string | number; converted_pairs: string | number };
type Dependencies = {
  readStart: () => Promise<Date | null>;
  readCounts: (start: Date, end: Date, now: Date) => Promise<Counts[]>;
};

function query(start: Date, end: Date, now: Date): string {
  const startMs = start.getTime();
  const endMs = end.getTime();
  const nowMs = now.getTime();
  return [
    'WITH viewers AS (',
    ' SELECT assumeNotNull(user_id) AS uid, assumeNotNull(creator_id) AS cid, min(timestamp) AS first_view',
    ' FROM analytics.events',
    " WHERE event_name = 'QualifiedNonFollowerView'",
    " AND user_id IS NOT NULL AND user_id != ''",
    " AND creator_id IS NOT NULL AND creator_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractUInt(properties, 'metric_version') = 1",
    " AND JSONExtractString(properties, 'metric_source') = 'server_verified'",
    " AND JSONExtractString(properties, 'playback_id') != ''",
    ' AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    ' AND timestamp < fromUnixTimestamp64Milli(' + endMs + ')',
    ' GROUP BY uid, cid',
    '), follows AS (',
    ' SELECT assumeNotNull(user_id) AS uid, assumeNotNull(creator_id) AS cid, timestamp AS followed_at',
    ' FROM analytics.events',
    " WHERE event_name = 'SubscriptionAdded'",
    " AND user_id IS NOT NULL AND user_id != ''",
    " AND creator_id IS NOT NULL AND creator_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractString(properties, 'metric_source') = 'server_success'",
    ' AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    ' AND timestamp < fromUnixTimestamp64Milli(' + nowMs + ')',
    ')',
    'SELECT',
    ' (SELECT count() FROM viewers) AS eligible_pairs,',
    ' (SELECT uniqExact(v.uid, v.cid) FROM viewers v INNER JOIN follows f',
    '   ON v.uid = f.uid AND v.cid = f.cid',
    '   WHERE f.followed_at >= v.first_view',
    '   AND f.followed_at < v.first_view + INTERVAL ' + FOLLOW_DAYS + ' DAY) AS converted_pairs',
  ].join('\n');
}

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readCounts: async (start, end, now) => {
    const client = getClickHouseClient();
    if (!client) throw new Error('ClickHouse is not configured');
    const result = await client.query({ query: query(start, end, now), format: 'JSONEachRow' });
    return (await result.json()) as Counts[];
  },
};

function validCount(value: string | number): number {
  const n = Number(value);
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isSafeInteger(n) || n < 0)
    throw new Error('Invalid follower conversion count');
  return n;
}

export async function getFollowerConversionRateMetric(
  now = new Date(),
  dependencies: Dependencies = defaultDependencies,
) {
  const empty = {
    available: false,
    status: 'not_armed' as 'not_armed' | 'collecting' | 'unavailable' | 'ready',
    cohortDays: COHORT_DAYS,
    followWindowDays: FOLLOW_DAYS,
    partialCoverage: true,
    eligibleViewerCreatorPairs: 0,
    convertedViewerCreatorPairs: 0,
    followerConversionRate: null as number | null,
    trackingStartedAt: null as string | null,
    window: { start: null as string | null, end: null as string | null },
  };
  try {
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid reporting time');
    const armed = await dependencies.readStart();
    if (!armed) return empty;
    if (!Number.isFinite(armed.getTime()) || armed > now) throw new Error('Invalid tracking start');
    const cohortEnd = new Date(now.getTime() - FOLLOW_DAYS * DAY_MS);
    const start = new Date(Math.max(armed.getTime(), cohortEnd.getTime() - COHORT_DAYS * DAY_MS));
    const base = {
      ...empty,
      trackingStartedAt: armed.toISOString(),
      window: { start: start.toISOString(), end: cohortEnd.toISOString() },
      partialCoverage: armed.getTime() > cohortEnd.getTime() - COHORT_DAYS * DAY_MS,
    };
    if (start >= cohortEnd) return { ...base, status: 'collecting' as const };
    const rows = await dependencies.readCounts(start, cohortEnd, now);
    if (rows.length !== 1) throw new Error('Missing or ambiguous follower conversion counts');
    const eligibleViewerCreatorPairs = validCount(rows[0].eligible_pairs);
    const convertedViewerCreatorPairs = validCount(rows[0].converted_pairs);
    if (convertedViewerCreatorPairs > eligibleViewerCreatorPairs)
      throw new Error('Inconsistent follower conversion counts');
    return {
      ...base,
      available: true,
      status: 'ready' as const,
      eligibleViewerCreatorPairs,
      convertedViewerCreatorPairs,
      followerConversionRate: eligibleViewerCreatorPairs
        ? Math.round((convertedViewerCreatorPairs / eligibleViewerCreatorPairs) * 10_000) / 10_000
        : null,
    };
  } catch (error) {
    console.error('[follower-conversion-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' as const };
  }
}
