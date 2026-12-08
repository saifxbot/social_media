import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'follow_unfollow_rates';

type EventRow = {
  active_users: string | number;
  channel_added: string | number;
  channel_removed: string | number;
  business_page_added: string | number;
  business_page_removed: string | number;
};

type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  queryEvents?: (query: string, params: Record<string, unknown>) => Promise<EventRow[]>;
};

export type FollowUnfollowRatesMetric = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  trackingStartedAt: string | null;
  activeUsers: number;
  followsAdded: number;
  followsRemoved: number;
  channelAdded: number;
  channelRemoved: number;
  businessPageAdded: number;
  businessPageRemoved: number;
  followsPer100ActiveUsers: number | null;
  unfollowsPer100ActiveUsers: number | null;
  netFollowsPer100ActiveUsers: number | null;
  window: { start: string; end: string };
};

const QUERY = `
  SELECT
    uniqExactIf(ifNull(user_id, ''), notEmpty(ifNull(user_id, ''))) AS active_users,
    uniqExactIf(event_id, event_name = 'SubscriptionAdded'
      AND notEmpty(ifNull(user_id, ''))
      AND isValidJSON(properties)
      AND JSONExtractString(properties, 'metric_source') = 'server_success') AS channel_added,
    uniqExactIf(event_id, event_name = 'SubscriptionRemoved'
      AND notEmpty(ifNull(user_id, ''))
      AND isValidJSON(properties)
      AND JSONExtractString(properties, 'metric_source') = 'server_success') AS channel_removed,
    uniqExactIf(event_id, event_name = 'BusinessPageFollowAdded'
      AND notEmpty(ifNull(user_id, ''))) AS business_page_added,
    uniqExactIf(event_id, event_name = 'BusinessPageFollowRemoved'
      AND notEmpty(ifNull(user_id, ''))) AS business_page_removed
  FROM analytics.events
  WHERE timestamp >= {window_start:DateTime64(3, 'UTC')}
    AND timestamp < {window_end:DateTime64(3, 'UTC')}
`;

function parseCount(value: bigint | number | string | undefined): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid follow/unfollow count');
  return count;
}

function per100(actions: number, activeUsers: number): number | null {
  return activeUsers > 0 ? Math.round((actions / activeUsers) * 10000) / 100 : null;
}

function clickHouseDate(date: Date): string {
  return date.toISOString().replace('T', ' ').replace('Z', '');
}

/** Successful follows per 100 users with any attributed ClickHouse activity in the same window. */
export async function getFollowUnfollowRates(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<FollowUnfollowRatesMetric> {
  const end = new Date(now);
  const rollingStart = new Date(end.getTime() - PERIOD_MS);
  const unavailable: FollowUnfollowRatesMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: false,
    trackingStartedAt: null,
    activeUsers: 0,
    followsAdded: 0,
    followsRemoved: 0,
    channelAdded: 0,
    channelRemoved: 0,
    businessPageAdded: 0,
    businessPageRemoved: 0,
    followsPer100ActiveUsers: null,
    unfollowsPer100ActiveUsers: null,
    netFollowsPer100ActiveUsers: null,
    window: { start: rollingStart.toISOString(), end: end.toISOString() },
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
    if (trackingStart === null) return unavailable;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime()) || trackingStart > end) {
      throw new Error('Invalid follow/unfollow tracking start');
    }

    const start = new Date(Math.max(rollingStart.getTime(), trackingStart.getTime()));
    const base: FollowUnfollowRatesMetric = {
      ...unavailable,
      trackingStartedAt: trackingStart.toISOString(),
      partialCoverage: start > rollingStart,
      window: { start: start.toISOString(), end: end.toISOString() },
    };
    const client = dependencies.queryEvents ? null : getClickHouseClient();
    if (!dependencies.queryEvents && !client) return { ...base, status: 'unavailable' };

    const params = { window_start: clickHouseDate(start), window_end: clickHouseDate(end) };
    const rows = dependencies.queryEvents
      ? await dependencies.queryEvents(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as EventRow[]);

    if (!rows[0]) throw new Error('Missing follow/unfollow result');
    const activeUsers = parseCount(rows[0].active_users);
    const channelAdded = parseCount(rows[0].channel_added);
    const channelRemoved = parseCount(rows[0].channel_removed);
    const businessPageAdded = parseCount(rows[0].business_page_added);
    const businessPageRemoved = parseCount(rows[0].business_page_removed);
    const followsAdded = parseCount(channelAdded + businessPageAdded);
    const followsRemoved = parseCount(channelRemoved + businessPageRemoved);
    if (activeUsers === 0 && (followsAdded > 0 || followsRemoved > 0)) {
      throw new Error('Follow actions exist without active users');
    }

    return {
      ...base,
      available: true,
      status: 'ready',
      activeUsers,
      followsAdded,
      followsRemoved,
      channelAdded,
      channelRemoved,
      businessPageAdded,
      businessPageRemoved,
      followsPer100ActiveUsers: per100(followsAdded, activeUsers),
      unfollowsPer100ActiveUsers: per100(followsRemoved, activeUsers),
      netFollowsPer100ActiveUsers: per100(followsAdded - followsRemoved, activeUsers),
    };
  } catch (error) {
    console.error('[follow-unfollow-rates] Query unavailable:', error);
    return { ...unavailable, status: 'unavailable' };
  }
}
