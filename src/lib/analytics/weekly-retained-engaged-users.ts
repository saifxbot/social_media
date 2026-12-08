import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const WEEK_MS = 7 * 24 * 60 * 60 * 1000;
const METRIC_KEY = 'weekly_retained_engaged_users';

type CountRow = {
  first_week_users: string | number;
  second_week_users: string | number;
  retained_users: string | number;
};

type Dependencies = {
  readTrackingStart?: () => Promise<Date | null>;
  runQuery?: (query: string, params: Record<string, unknown>) => Promise<CountRow[]>;
};

export type WeeklyRetainedEngagedUsersMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  firstWeekUsers: number;
  secondWeekUsers: number;
  retainedUsers: number;
  retentionRate: number | null;
  trackingStartedAt: string | null;
  firstWeek: { start: string; end: string };
  secondWeek: { start: string; end: string };
};

const QUERY = `
  WITH per_user AS (
    SELECT
      ifNull(user_id, '') AS identified_user,
      max(toUInt8(timestamp >= {first_start:DateTime64(3, 'UTC')}
        AND timestamp < {second_start:DateTime64(3, 'UTC')})) AS first_week,
      max(toUInt8(timestamp >= {second_start:DateTime64(3, 'UTC')}
        AND timestamp < {second_end:DateTime64(3, 'UTC')})) AS second_week
    FROM analytics.events
    WHERE timestamp >= {first_start:DateTime64(3, 'UTC')}
      AND timestamp < {second_end:DateTime64(3, 'UTC')}
      AND event_name IN ('QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated')
      AND notEmpty(ifNull(user_id, ''))
    GROUP BY identified_user
  )
  SELECT
    countIf(first_week = 1) AS first_week_users,
    countIf(second_week = 1) AS second_week_users,
    countIf(first_week = 1 AND second_week = 1) AS retained_users
  FROM per_user
`;

function utcMonday(date: Date): Date {
  const start = new Date(Date.UTC(date.getUTCFullYear(), date.getUTCMonth(), date.getUTCDate()));
  start.setUTCDate(start.getUTCDate() - ((start.getUTCDay() + 6) % 7));
  return start;
}

function parseCount(value: string | number | undefined): number {
  const count = Number(value);
  if (!Number.isSafeInteger(count) || count < 0) throw new Error('Invalid WREU count');
  return count;
}

function clickHouseDate(date: Date): string {
  return date.toISOString().replace('T', ' ').replace('Z', '');
}

/** Two adjacent completed UTC weeks; only fully instrumented weeks are eligible. */
export async function getWeeklyRetainedEngagedUsers(
  now = new Date(),
  dependencies: Dependencies = {},
): Promise<WeeklyRetainedEngagedUsersMetric> {
  const currentWeekStart = utcMonday(now);
  const secondStart = new Date(currentWeekStart.getTime() - WEEK_MS);
  const firstStart = new Date(secondStart.getTime() - WEEK_MS);
  const result: WeeklyRetainedEngagedUsersMetric = {
    available: false,
    status: 'not_armed',
    firstWeekUsers: 0,
    secondWeekUsers: 0,
    retainedUsers: 0,
    retentionRate: null,
    trackingStartedAt: null,
    firstWeek: { start: firstStart.toISOString(), end: secondStart.toISOString() },
    secondWeek: { start: secondStart.toISOString(), end: currentWeekStart.toISOString() },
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

    if (trackingStart === null) return result;
    if (!(trackingStart instanceof Date) || !Number.isFinite(trackingStart.getTime())) {
      throw new Error('Invalid WREU tracking start');
    }
    result.trackingStartedAt = trackingStart.toISOString();

    // Do not interpret pre-deployment or partially instrumented weeks as zero retention.
    if (firstStart < trackingStart) return { ...result, status: 'collecting' };

    const client = dependencies.runQuery ? null : getClickHouseClient();
    if (!dependencies.runQuery && !client) return { ...result, status: 'unavailable' };

    const params = {
      first_start: clickHouseDate(firstStart),
      second_start: clickHouseDate(secondStart),
      second_end: clickHouseDate(currentWeekStart),
    };
    const rows = dependencies.runQuery
      ? await dependencies.runQuery(QUERY, params)
      : ((await (
          await client!.query({ query: QUERY, query_params: params, format: 'JSONEachRow' })
        ).json()) as CountRow[]);
    if (!rows[0]) throw new Error('Missing WREU query result');

    const firstWeekUsers = parseCount(rows[0].first_week_users);
    const secondWeekUsers = parseCount(rows[0].second_week_users);
    const retainedUsers = parseCount(rows[0].retained_users);
    if (retainedUsers > firstWeekUsers || retainedUsers > secondWeekUsers) {
      throw new Error('Inconsistent WREU counts');
    }

    return {
      ...result,
      available: true,
      status: 'ready',
      firstWeekUsers,
      secondWeekUsers,
      retainedUsers,
      retentionRate: firstWeekUsers > 0 ? Math.round((retainedUsers / firstWeekUsers) * 10000) / 10000 : null,
    };
  } catch (error) {
    console.error('[weekly-retained-engaged-users] Query unavailable:', error);
    return { ...result, status: 'unavailable' };
  }
}
