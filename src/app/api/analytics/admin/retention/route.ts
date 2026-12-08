import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware';
import prisma from '@/lib/prisma/prisma';
import { isClickHouseConfigured, queryClickHouse } from '@/lib/clickhouse';
import { getTimeToActivationMetric } from '@/lib/analytics/time-to-activation';
import { getOnboardingStepLatency } from '@/lib/analytics/onboarding-step-latency';
import { getWeeklyRetainedEngagedUsers } from '@/lib/analytics/weekly-retained-engaged-users';
import { getUserLifecycleMix } from '@/lib/analytics/user-lifecycle-mix';
import { getVisitorToSignupMetric } from '@/lib/analytics/visitor-to-signup';
import { getAcquisitionSourceQuality } from '@/lib/analytics/acquisition-source-quality';

export const dynamic = 'force-dynamic';

const RESURRECTION_DAYS = 30;
const RESURRECTION_REPORT_DAYS = 30;

type CohortRow = {
  cohort_week: Date;
  cohort_size: bigint;
  d1: bigint;
  d7: bigint;
  d30: bigint;
  d1_mature: boolean;
  d7_mature: boolean;
  d30_mature: boolean;
};

type ResurrectionRow = {
  eligible_dormant_users: string | number;
  resurrected_users: string | number;
  resurrection_rate: string | number;
  first_event_at: string | null;
  latest_event_at: string | null;
  history_sufficient: number | boolean;
  period_has_data: number | boolean;
};

type TimeBetweenSessionsRow = {
  median_hours: number | null;
  users_with_data: bigint;
};

type OnboardingCompletionRow = {
  eligible_users: bigint;
  completed_users: bigint;
};

export async function GET(_req: NextRequest) {
  try {
    const authResult = await requireAuth(_req, 'analytics.view');

    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;

      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const [
      cohortRows,
      churnSummary,
      sessionFreqBuckets,
      onboardingFunnel,
      inactivityTriggers,
      sessionDurationTrend,
      timeBetweenSessionsRows,
      onboardingCompletionRows,
    ] = await Promise.all([
      prisma.$queryRaw<CohortRow[]>`
        WITH cohorts AS (
          SELECT id, "createdAt"
          FROM "User"
          WHERE "createdAt" >= NOW() - INTERVAL '84 days'
        )
        SELECT
          DATE_TRUNC('week', c."createdAt") AS cohort_week,
          COUNT(DISTINCT c.id)::bigint AS cohort_size,
          COUNT(DISTINCT CASE WHEN s."startTime" >= c."createdAt" + INTERVAL '1 day' THEN s."userId" END)::bigint AS d1,
          COUNT(DISTINCT CASE WHEN s."startTime" >= c."createdAt" + INTERVAL '7 days' THEN s."userId" END)::bigint AS d7,
          COUNT(DISTINCT CASE WHEN s."startTime" >= c."createdAt" + INTERVAL '30 days' THEN s."userId" END)::bigint AS d30,
          MAX(c."createdAt") <= NOW() - INTERVAL '1 day' AS d1_mature,
          MAX(c."createdAt") <= NOW() - INTERVAL '7 days' AS d7_mature,
          MAX(c."createdAt") <= NOW() - INTERVAL '30 days' AS d30_mature
        FROM cohorts c
        LEFT JOIN "UserSession" s
          ON s."userId" = c.id
        GROUP BY DATE_TRUNC('week', c."createdAt")
        ORDER BY cohort_week DESC
      `,

      prisma.userEngagementMetrics
        .aggregate({
          _count: { id: true },
        })
        .then(async (total) => {
          const [atRisk, churned] = await Promise.all([
            prisma.userEngagementMetrics.count({
              where: {
                isAtRisk: true,
                isChurned: false,
              },
            }),
            prisma.userEngagementMetrics.count({
              where: {
                isChurned: true,
              },
            }),
          ]);

          return {
            total: total._count.id,
            atRisk,
            churned,
          };
        }),

      prisma.$queryRaw<{ bucket: string; count: bigint }[]>`
        SELECT
          CASE
            WHEN "sessionFrequency30d" = 0 THEN '0 (inactive)'
            WHEN "sessionFrequency30d" < 0.5 THEN '< 0.5/day'
            WHEN "sessionFrequency30d" < 1 THEN '0.5-1/day'
            WHEN "sessionFrequency30d" < 2 THEN '1-2/day'
            ELSE '2+/day'
          END AS bucket,
          COUNT(*)::bigint AS count
        FROM "UserEngagementMetrics"
        GROUP BY bucket
        ORDER BY MIN("sessionFrequency30d")
      `,

      prisma.$queryRaw<
        {
          started: bigint;
          completed: bigint;
          profile: bigint;
          first_video: bigint;
          first_post: bigint;
        }[]
      >`
          SELECT
            COUNT(
              DISTINCT CASE
                WHEN "eventType" = 'ONBOARDING_STARTED'
                THEN "userId"
              END
            )::bigint AS started,

            COUNT(
              DISTINCT CASE
                WHEN "eventType" = 'ONBOARDING_COMPLETED'
                THEN "userId"
              END
            )::bigint AS completed,

            COUNT(
              DISTINCT CASE
                WHEN "eventType" = 'PROFILE_COMPLETED'
                THEN "userId"
              END
            )::bigint AS profile,

            COUNT(
              DISTINCT CASE
                WHEN "eventType" = 'FIRST_VIDEO'
                THEN "userId"
              END
            )::bigint AS first_video,

            COUNT(
              DISTINCT CASE
                WHEN "eventType" = 'FIRST_POST'
                THEN "userId"
              END
            )::bigint AS first_post

          FROM "UserLifecycleEvent"

          WHERE "eventType" IN (
            'ONBOARDING_STARTED',
            'ONBOARDING_COMPLETED',
            'PROFILE_COMPLETED',
            'FIRST_VIDEO',
            'FIRST_POST'
          )
        `.then(([row]) => {
        const started = Number(row?.started ?? 0);
        const completed = Number(row?.completed ?? 0);
        const profile = Number(row?.profile ?? 0);
        const firstVideo = Number(row?.first_video ?? 0);
        const firstPost = Number(row?.first_post ?? 0);

        return {
          started,
          completed,
          profile,
          firstVideo,
          firstPost,
          completionRate: started > 0 ? Math.round((completed / started) * 100) : 0,
        };
      }),

      prisma.$queryRaw<{ event: string; count: bigint }[]>`
        SELECT
          "lastEventBeforeInactive" AS event,
          COUNT(*)::bigint AS count
        FROM "UserEngagementMetrics"
        WHERE "lastEventBeforeInactive" IS NOT NULL
        GROUP BY "lastEventBeforeInactive"
        ORDER BY count DESC
        LIMIT 8
      `,

      prisma.$queryRaw<
        {
          date: Date;
          avg_duration_sec: number;
          session_count: bigint;
        }[]
      >`
        SELECT
          DATE_TRUNC('day', "startTime") AS date,
          AVG(duration)::float AS avg_duration_sec,
          COUNT(*)::bigint AS session_count
        FROM "UserSession"
        WHERE "startTime" >= NOW() - INTERVAL '30 days'
          AND duration IS NOT NULL
          AND duration > 0
          AND duration <= 14400 -- 4h cap; excludes runaway/never-closed sessions from skewing the average
        GROUP BY DATE_TRUNC('day', "startTime")
        ORDER BY date
      `,

      prisma.$queryRaw<TimeBetweenSessionsRow[]>`
        SELECT
          PERCENTILE_CONT(0.5) WITHIN GROUP (
            ORDER BY "medianTimeBetweenSessionsHours"
          )::float AS median_hours,
          COUNT(*)::bigint AS users_with_data
        FROM "UserEngagementMetrics"
        WHERE "medianTimeBetweenSessionsHours" > 0
      `,

      prisma.$queryRaw<OnboardingCompletionRow[]>`
        SELECT
          COUNT(DISTINCT u.id)::bigint AS eligible_users,
          COUNT(
            DISTINCT CASE
              WHEN m."onboardingCompletionDays" IS NOT NULL
              THEN u.id
            END
          )::bigint AS completed_users
        FROM "User" u
        LEFT JOIN "UserEngagementMetrics" m
          ON m."userId" = u.id
        WHERE u."createdAt" <= NOW() - INTERVAL '7 days'
      `,
    ]);

    const resurrectionRows = await queryClickHouse<ResurrectionRow>(
      `
        WITH
          now() AS period_end,
          period_end - toIntervalDay({report_days:UInt32}) AS period_start,
          period_start - toIntervalDay({resurrection_days:UInt32}) AS dormancy_cutoff,

        data_bounds AS (
          SELECT
            minOrNull(timestamp) AS first_event_at,
            maxOrNull(timestamp) AS latest_event_at
          FROM analytics.events
        ),

        session_users AS (
          SELECT
            session_id,

            uniqExactIf(
              user_id,
              user_id IS NOT NULL AND user_id != ''
            ) AS user_count_in_session,

            anyIf(
              user_id,
              user_id IS NOT NULL AND user_id != ''
            ) AS mapped_user_id

          FROM analytics.events
          GROUP BY session_id
        ),

        resolved_activity AS (
          SELECT
            e.timestamp,
            e.event_name,

            if(
              e.user_id IS NOT NULL AND e.user_id != '',
              e.user_id,
              if(
                s.user_count_in_session = 1,
                s.mapped_user_id,
                NULL
              )
            ) AS resolved_user_id

          FROM analytics.events AS e

          LEFT JOIN session_users AS s
            ON e.session_id = s.session_id

          WHERE e.event_name IN (
            'SessionStarted',
            'PageViewed',
            'VideoPlayStarted',
            'LikeAdded',
            'CommentSubmitted',
            'ShareInitiated'
          )
        ),

        valid_activity AS (
          SELECT
            resolved_user_id AS user_id,
            timestamp
          FROM resolved_activity
          WHERE resolved_user_id IS NOT NULL
            AND resolved_user_id != ''
        ),

        last_activity_before_period AS (
          SELECT
            user_id,
            max(timestamp) AS last_activity_before_start
          FROM valid_activity
          WHERE timestamp < period_start
          GROUP BY user_id
        ),

        eligible_dormant AS (
          SELECT
            user_id
          FROM last_activity_before_period
          WHERE last_activity_before_start <= dormancy_cutoff
        ),

        returned_users AS (
          SELECT
            user_id,
            toUInt8(1) AS did_return
          FROM valid_activity
          WHERE timestamp >= period_start
            AND timestamp < period_end
          GROUP BY user_id
        ),

        metric AS (
          SELECT
            count() AS eligible_dormant_users,

            countIf(r.did_return = 1) AS resurrected_users,

            coalesce(
              round(
                100.0 * countIf(r.did_return = 1)
                / nullIf(count(), 0),
                2
              ),
              0
            ) AS resurrection_rate

          FROM eligible_dormant AS d

          LEFT JOIN returned_users AS r
            ON d.user_id = r.user_id
        )

        SELECT
          m.eligible_dormant_users,
          m.resurrected_users,
          m.resurrection_rate,
          b.first_event_at,
          b.latest_event_at,

          (
            b.first_event_at IS NOT NULL
            AND b.first_event_at <= dormancy_cutoff
          ) AS history_sufficient,

          (
            b.latest_event_at IS NOT NULL
            AND b.latest_event_at >= period_start
          ) AS period_has_data

        FROM metric AS m
        CROSS JOIN data_bounds AS b
        `,
      {
        report_days: RESURRECTION_REPORT_DAYS,
        resurrection_days: RESURRECTION_DAYS,
      },
    );

    const clickHouseConfigured = isClickHouseConfigured();
    const resurrectionRow = resurrectionRows[0] ?? null;

    const resurrectionAvailable = clickHouseConfigured && resurrectionRow !== null;

    const resurrectionHistorySufficient = resurrectionAvailable
      ? Boolean(Number(resurrectionRow!.history_sufficient))
      : false;

    const resurrectionPeriodHasData = resurrectionAvailable ? Boolean(Number(resurrectionRow!.period_has_data)) : false;

    const eligibleDormantUsers = resurrectionAvailable ? Number(resurrectionRow!.eligible_dormant_users) : null;

    const resurrectedLast30d =
      resurrectionAvailable && resurrectionHistorySufficient && resurrectionPeriodHasData
        ? Number(resurrectionRow!.resurrected_users)
        : null;

    const resurrectionRate =
      resurrectionAvailable && resurrectionHistorySufficient && resurrectionPeriodHasData
        ? Number(resurrectionRow!.resurrection_rate)
        : null;

    const ttfmaRows = await queryClickHouse<{
      date: string;
      avg_ttfma_sec: string;
    }>(`
      SELECT
        toDate(timestamp) AS date,
        avg(
          JSONExtractFloat(
            properties,
            'time_to_first_action_sec'
          )
        ) AS avg_ttfma_sec
      FROM analytics.events
      WHERE event_name = 'SessionEnded'
        AND timestamp >= now() - INTERVAL 30 DAY
        AND timestamp < now()
        AND isValidJSON(properties)
        AND JSONExtractUInt(properties, 'ttfma_metric_version') = 2
        AND JSONType(properties, 'time_to_first_action_sec') IN ('Int64', 'UInt64', 'Float64')
        AND JSONExtractFloat(properties, 'time_to_first_action_sec') >= 0
      GROUP BY date
      ORDER BY date
    `);

    const ttfmaTrend =
      ttfmaRows.length > 0
        ? ttfmaRows.map((r) => ({
            date: r.date,
            avgTtfmaSec: Math.round(Number(r.avg_ttfma_sec)),
          }))
        : null;

    const timeBetweenSessionsRow = timeBetweenSessionsRows[0] ?? null;

    const timeBetweenSessionsMedianHours =
      timeBetweenSessionsRow?.median_hours != null
        ? Math.round(Number(timeBetweenSessionsRow.median_hours) * 100) / 100
        : null;

    const timeBetweenSessionsUsers = timeBetweenSessionsRow ? Number(timeBetweenSessionsRow.users_with_data) : 0;

    const timeBetweenSessionsAvailable = timeBetweenSessionsMedianHours !== null && timeBetweenSessionsUsers > 0;

    const onboardingCompletionRow = onboardingCompletionRows[0] ?? null;

    const onboardingCompletionEligibleUsers = onboardingCompletionRow
      ? Number(onboardingCompletionRow.eligible_users)
      : 0;

    const onboardingCompletionCompletedUsers = onboardingCompletionRow
      ? Number(onboardingCompletionRow.completed_users)
      : 0;

    const onboardingCompletionRate =
      onboardingCompletionEligibleUsers > 0
        ? Math.round((onboardingCompletionCompletedUsers / onboardingCompletionEligibleUsers) * 100)
        : 0;

    const n = (b: bigint) => Number(b);

    const cohortRetention = cohortRows.map((r) => ({
      cohortWeek: r.cohort_week.toISOString().slice(0, 10),
      cohortSize: n(r.cohort_size),
      d1Rate: r.d1_mature && n(r.cohort_size) > 0 ? Math.round((n(r.d1) / n(r.cohort_size)) * 100) : null,
      d7Rate: r.d7_mature && n(r.cohort_size) > 0 ? Math.round((n(r.d7) / n(r.cohort_size)) * 100) : null,
      d30Rate: r.d30_mature && n(r.cohort_size) > 0 ? Math.round((n(r.d30) / n(r.cohort_size)) * 100) : null,
    }));

    const [
      timeToActivation,
      weeklyRetainedEngagedUsers,
      userLifecycleMix,
      visitorToSignupConversion,
      acquisitionSourceQuality,
    ] = await Promise.all([
      getTimeToActivationMetric(),
      getWeeklyRetainedEngagedUsers(),
      getUserLifecycleMix(),
      getVisitorToSignupMetric(),
      getAcquisitionSourceQuality(),
    ]);
    const onboardingStepLatency = await getOnboardingStepLatency().catch((error) => {
      console.error('[retention] Onboarding latency unavailable:', error);
      return null;
    });

    return NextResponse.json({
      cohortRetention,

      churnSummary: {
        ...churnSummary,

        resurrectedLast30d,
        resurrectionRate,
        eligibleDormantUsers,

        resurrectionAvailable,
        resurrectionHistorySufficient,
        resurrectionPeriodHasData,

        resurrectionPeriodDays: RESURRECTION_REPORT_DAYS,

        resurrectionThresholdDays: RESURRECTION_DAYS,

        resurrectionFirstEventAt: resurrectionRow?.first_event_at ?? null,

        resurrectionLatestEventAt: resurrectionRow?.latest_event_at ?? null,
      },

      timeBetweenSessions: {
        medianHours: timeBetweenSessionsMedianHours,
        usersWithData: timeBetweenSessionsUsers,
        available: timeBetweenSessionsAvailable,
      },

      sessionFrequencyDistribution: sessionFreqBuckets.map((r) => ({
        bucket: r.bucket,
        count: n(r.count),
      })),

      onboardingFunnel,
      userLifecycleMix,
      visitorToSignupConversion,
      acquisitionSourceQuality,
      timeToActivation,
      weeklyRetainedEngagedUsers,

      onboardingCompletion: {
        eligibleUsers: onboardingCompletionEligibleUsers,
        completedUsers: onboardingCompletionCompletedUsers,
        completionRate: onboardingCompletionRate,
        windowDays: 7,
      },

      onboardingStepLatency,

      inactivityTriggers: inactivityTriggers.map((r) => ({
        event: r.event,
        count: n(r.count),
      })),

      sessionDurationTrend: sessionDurationTrend.map((r) => ({
        date: r.date.toISOString().slice(0, 10),
        avgDurationSec: Math.round(r.avg_duration_sec),
        sessionCount: n(r.session_count),
      })),

      ttfmaTrend,
    });
  } catch (error) {
    console.error('[retention] Error:', error);

    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
