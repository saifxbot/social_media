import { getClickHouseClient } from '@/lib/clickhouse';
import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'unique_reach';

type RawRow = Record<string, unknown>;
type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<RawRow[]>;
};

export type UniqueReachMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  uniqueAccounts: number;
  reachedContents: number;
  reachedCreators: number;
  exposureEvents: number;
  unattributedCreatorEvents: number;
  topContent: Array<{ contentType: 'post' | 'video'; contentId: string; uniqueAccounts: number }>;
  topCreators: Array<{ creatorId: string; uniqueAccounts: number }>;
  window: { start: string; end: string };
};

const FILTER = `
  event_name = 'ContentExposed'
  AND platform = 'web'
  AND timestamp >= {window_start:DateTime64(3, 'UTC')}
  AND timestamp < {window_end:DateTime64(3, 'UTC')}
  AND notEmpty(ifNull(user_id, ''))
  AND notEmpty(ifNull(content_id, ''))
  AND isValidJSON(properties)
  AND JSONExtractString(properties, 'object_type') IN ('post', 'video')
  AND JSONExtractUInt(properties, 'metric_version') = 1
  AND JSONExtractUInt(properties, 'visible_ms') >= 1000
  AND JSONExtractFloat(properties, 'min_viewport_ratio') >= 0.5
`;

const OVERALL_QUERY = `
  SELECT
    uniqExact(user_id) AS unique_accounts,
    uniqExact(tuple(JSONExtractString(properties, 'object_type'), content_id)) AS reached_contents,
    uniqExactIf(creator_id, notEmpty(ifNull(creator_id, ''))) AS reached_creators,
    count() AS exposure_events,
    countIf(empty(ifNull(creator_id, ''))) AS unattributed_creator_events
  FROM analytics.events WHERE ${FILTER}
`;

const CONTENT_QUERY = `
  SELECT JSONExtractString(properties, 'object_type') AS content_type,
         content_id, uniqExact(user_id) AS unique_accounts
  FROM analytics.events WHERE ${FILTER}
  GROUP BY content_type, content_id
  ORDER BY unique_accounts DESC, content_type ASC, content_id ASC
  LIMIT 10
`;

const CREATOR_QUERY = `
  SELECT creator_id, uniqExact(user_id) AS unique_accounts
  FROM analytics.events WHERE ${FILTER}
    AND notEmpty(ifNull(creator_id, ''))
  GROUP BY creator_id
  ORDER BY unique_accounts DESC, creator_id ASC
  LIMIT 10
`;

function count(value: unknown): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid unique-reach count');
  return parsed;
}

function nonempty(value: unknown): string {
  if (typeof value !== 'string' || !value.trim()) throw new Error('Invalid unique-reach identity');
  return value;
}

/** Distinct signed-in accounts exposed to web content and creators in a post-deploy 30-day window. */
export async function getUniqueReachMetric(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<UniqueReachMetric> {
  const end = new Date(now);
  const start = new Date(end.getTime() - PERIOD_MS);
  const empty: UniqueReachMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    uniqueAccounts: 0,
    reachedContents: 0,
    reachedCreators: 0,
    exposureEvents: 0,
    unattributedCreatorEvents: 0,
    topContent: [],
    topCreators: [],
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const trackingStart = dependencies.readTrackingStart
      ? await dependencies.readTrackingStart()
      : (
          await prisma.$queryRaw<{ startedAt: Date }[]>`
            SELECT "startedAt" FROM "AnalyticsMetricTracking"
            WHERE "metricKey" = ${METRIC_KEY}
          `
        )[0]?.startedAt ?? null;
    if (trackingStart === null) return empty;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > end) {
      throw new Error('Invalid unique-reach tracking start');
    }

    const effectiveStart = new Date(Math.max(start.getTime(), trackingStart.getTime()));
    const base = {
      ...empty,
      partialCoverage: effectiveStart > start,
      trackingStartedAt: trackingStart.toISOString(),
      window: { start: effectiveStart.toISOString(), end: end.toISOString() },
    };
    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...base, status: 'unavailable' };
    const params = {
      window_start: effectiveStart.toISOString().replace('T', ' ').replace('Z', ''),
      window_end: end.toISOString().replace('T', ' ').replace('Z', ''),
    };
    const runQuery = async (query: string): Promise<RawRow[]> =>
      dependencies.runQuery
        ? dependencies.runQuery(query, params)
        : ((await (await client!.query({ query, query_params: params, format: 'JSONEachRow' })).json()) as RawRow[]);

    const [overallRows, contentRows, creatorRows] = await Promise.all([
      runQuery(OVERALL_QUERY),
      runQuery(CONTENT_QUERY),
      runQuery(CREATOR_QUERY),
    ]);
    if (overallRows.length !== 1 || contentRows.length > 10 || creatorRows.length > 10) {
      throw new Error('Incomplete unique-reach result');
    }
    const overall = overallRows[0];
    const uniqueAccounts = count(overall.unique_accounts);
    const reachedContents = count(overall.reached_contents);
    const reachedCreators = count(overall.reached_creators);
    const exposureEvents = count(overall.exposure_events);
    const unattributedCreatorEvents = count(overall.unattributed_creator_events);
    if (
      uniqueAccounts > exposureEvents ||
      reachedContents > exposureEvents ||
      reachedCreators > exposureEvents ||
      unattributedCreatorEvents > exposureEvents
    ) {
      throw new Error('Inconsistent unique-reach totals');
    }

    const topContent: UniqueReachMetric['topContent'] = contentRows.map((row) => {
      if (row.content_type !== 'post' && row.content_type !== 'video') {
        throw new Error('Invalid content type');
      }
      const reach = count(row.unique_accounts);
      if (reach === 0 || reach > uniqueAccounts) throw new Error('Invalid content reach');
      return { contentType: row.content_type, contentId: nonempty(row.content_id), uniqueAccounts: reach };
    });
    const topCreators = creatorRows.map((row) => {
      const reach = count(row.unique_accounts);
      if (reach === 0 || reach > uniqueAccounts) throw new Error('Invalid creator reach');
      return { creatorId: nonempty(row.creator_id), uniqueAccounts: reach };
    });
    if (
      topContent.length > reachedContents ||
      topCreators.length > reachedCreators ||
      new Set(topContent.map((row) => `${row.contentType}:${row.contentId}`)).size !== topContent.length ||
      new Set(topCreators.map((row) => row.creatorId)).size !== topCreators.length
    ) {
      throw new Error('Inconsistent unique-reach ranking');
    }
    return {
      ...base,
      available: true,
      status: 'ready',
      uniqueAccounts,
      reachedContents,
      reachedCreators,
      exposureEvents,
      unattributedCreatorEvents,
      topContent,
      topCreators,
    };
  } catch (error) {
    console.error('[unique-reach] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}
