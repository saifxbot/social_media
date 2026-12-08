import { NextRequest, NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { requireAuth } from '@/lib/middleware';

export const dynamic = 'force-dynamic';

type Dimension = 'country' | 'gender' | 'age' | 'interest' | 'signup_week';
type NumberRow = { value: bigint };
type SegmentRow = {
  label: string;
  users: bigint;
  active: bigint;
  sessions: bigint;
  duration_seconds: bigint;
  duration_sessions: bigint;
  d7_eligible: bigint;
  d7_retained: bigint;
};
type DailyRow = { day: string; value: bigint };
type WeekRow = {
  week: string;
  signups: bigint;
  d1_eligible: bigint;
  d1_retained: bigint;
  d7_eligible: bigint;
  d7_retained: bigint;
  d30_eligible: bigint;
  d30_retained: bigint;
};

const dimensions: Record<Dimension, Prisma.Sql> = {
  country: Prisma.sql`COALESCE(NULLIF(UPPER(u.country), ''), 'Unknown')`,
  gender: Prisma.sql`COALESCE(u.gender::text, 'Unknown')`,
  age: Prisma.sql`CASE WHEN u."birthDate" IS NULL THEN 'Unknown'
    WHEN DATE_PART('year', AGE(CURRENT_DATE, u."birthDate")) < 18 THEN 'Under 18'
    WHEN DATE_PART('year', AGE(CURRENT_DATE, u."birthDate")) < 25 THEN '18-24'
    WHEN DATE_PART('year', AGE(CURRENT_DATE, u."birthDate")) < 35 THEN '25-34'
    WHEN DATE_PART('year', AGE(CURRENT_DATE, u."birthDate")) < 45 THEN '35-44'
    WHEN DATE_PART('year', AGE(CURRENT_DATE, u."birthDate")) < 55 THEN '45-54'
    ELSE '55+' END`,
  interest: Prisma.sql`COALESCE(NULLIF(i."interestKey", ''), 'Unknown')`,
  signup_week: Prisma.sql`TO_CHAR(DATE_TRUNC('week', u."createdAt"), 'YYYY-MM-DD')`,
};

const count = (value: bigint | number) => Number(value);
const rate = (numerator: bigint, denominator: bigint) =>
  denominator > 0n ? Math.round((Number(numerator) / Number(denominator)) * 1000) / 10 : null;
const utcDay = (date: Date) => date.toISOString().slice(0, 10);

export async function GET(req: NextRequest) {
  const auth = await requireAuth(req, 'analytics.view');
  if (!auth.success) {
    return NextResponse.json(
      { error: auth.error?.message ?? 'Unauthorized' },
      { status: auth.error?.code === 'PERMISSION_DENIED' ? 403 : 401 },
    );
  }

  const daysParam = Number(req.nextUrl.searchParams.get('days') ?? 28);
  const days = [7, 28, 90].includes(daysParam) ? daysParam : 28;
  const requestedDimension = req.nextUrl.searchParams.get('dimension') ?? 'country';
  const dimension: Dimension = Object.hasOwn(dimensions, requestedDimension)
    ? (requestedDimension as Dimension)
    : 'country';
  const now = new Date();
  const start = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + 1));
  const d7Cutoff = new Date(now.getTime() - 8 * 86_400_000);
  const weekStart = new Date(now.getTime() - 12 * 7 * 86_400_000);
  const labelSql = dimensions[dimension];
  const interestJoin =
    dimension === 'interest' ? Prisma.sql`LEFT JOIN "UserInterest" i ON i."userId" = u.id` : Prisma.empty;
  const signupFilter = dimension === 'signup_week' ? Prisma.sql`AND u."createdAt" >= ${start}` : Prisma.empty;

  try {
    const [segments, registeredRows, activeRows, d7Rows, dailyRegistrations, dailyActivity, weekly] = await Promise.all(
      [
        prisma.$queryRaw<SegmentRow[]>(Prisma.sql`
        WITH session_stats AS (
          SELECT s."userId", COUNT(*)::bigint AS sessions,
            COUNT(*) FILTER (WHERE s.duration BETWEEN 0 AND 14400)::bigint AS duration_sessions,
            COALESCE(SUM(s.duration) FILTER (WHERE s.duration BETWEEN 0 AND 14400), 0)::bigint AS duration_seconds
          FROM "UserSession" s
          WHERE s."startTime" >= ${start} AND s."startTime" < ${now}
          GROUP BY s."userId"
        ), d7 AS (
          SELECT u.id, EXISTS (
            SELECT 1 FROM "UserSession" s
            WHERE s."userId" = u.id
              AND s."startTime" >= u."createdAt" + INTERVAL '6 days'
              AND s."startTime" < u."createdAt" + INTERVAL '8 days'
          ) AS retained
          FROM "User" u
          WHERE u."deletedAt" IS NULL AND u."createdAt" >= ${start} AND u."createdAt" <= ${d7Cutoff}
        )
        SELECT ${labelSql} AS label,
          COUNT(DISTINCT u.id)::bigint AS users,
          COUNT(DISTINCT u.id) FILTER (WHERE ss.sessions > 0)::bigint AS active,
          COALESCE(SUM(ss.sessions), 0)::bigint AS sessions,
          COALESCE(SUM(ss.duration_seconds), 0)::bigint AS duration_seconds,
          COALESCE(SUM(ss.duration_sessions), 0)::bigint AS duration_sessions,
          COUNT(DISTINCT d7.id)::bigint AS d7_eligible,
          COUNT(DISTINCT d7.id) FILTER (WHERE d7.retained)::bigint AS d7_retained
        FROM "User" u
        ${interestJoin}
        LEFT JOIN session_stats ss ON ss."userId" = u.id
        LEFT JOIN d7 ON d7.id = u.id
        WHERE u."deletedAt" IS NULL ${signupFilter}
        GROUP BY 1 ORDER BY active DESC, users DESC LIMIT 20
      `),
        prisma.$queryRaw<NumberRow[]>`
        SELECT COUNT(*)::bigint AS value FROM "User" WHERE "deletedAt" IS NULL
      `,
        prisma.$queryRaw<NumberRow[]>`
        SELECT COUNT(DISTINCT s."userId")::bigint AS value FROM "UserSession" s
        JOIN "User" u ON u.id = s."userId"
        WHERE u."deletedAt" IS NULL AND s."startTime" >= ${start} AND s."startTime" < ${now}
      `,
        prisma.$queryRaw<Array<{ eligible: bigint; retained: bigint }>>`
        SELECT COUNT(*)::bigint AS eligible, COUNT(*) FILTER (WHERE EXISTS (
          SELECT 1 FROM "UserSession" s WHERE s."userId" = u.id
          AND s."startTime" >= u."createdAt" + INTERVAL '6 days'
          AND s."startTime" < u."createdAt" + INTERVAL '8 days'
        ))::bigint AS retained
        FROM "User" u WHERE u."deletedAt" IS NULL
          AND u."createdAt" >= ${start} AND u."createdAt" <= ${d7Cutoff}
      `,
        prisma.$queryRaw<DailyRow[]>`
        SELECT TO_CHAR("createdAt", 'YYYY-MM-DD') AS day, COUNT(*)::bigint AS value
        FROM "User" WHERE "deletedAt" IS NULL AND "createdAt" >= ${start} AND "createdAt" < ${now}
        GROUP BY 1 ORDER BY 1
      `,
        prisma.$queryRaw<Array<{ day: string; active: bigint; sessions: bigint }>>`
        SELECT TO_CHAR(s."startTime", 'YYYY-MM-DD') AS day,
          COUNT(DISTINCT s."userId")::bigint AS active, COUNT(*)::bigint AS sessions
        FROM "UserSession" s JOIN "User" u ON u.id = s."userId"
        WHERE u."deletedAt" IS NULL AND s."startTime" >= ${start} AND s."startTime" < ${now}
        GROUP BY 1 ORDER BY 1
      `,
        prisma.$queryRaw<WeekRow[]>`
        WITH eligible AS (
          SELECT u.id, u."createdAt", TO_CHAR(DATE_TRUNC('week', u."createdAt"), 'YYYY-MM-DD') AS week,
            EXISTS (SELECT 1 FROM "UserSession" s WHERE s."userId" = u.id AND s."startTime" >= u."createdAt" + INTERVAL '1 day' AND s."startTime" < u."createdAt" + INTERVAL '2 days') AS d1,
            EXISTS (SELECT 1 FROM "UserSession" s WHERE s."userId" = u.id AND s."startTime" >= u."createdAt" + INTERVAL '6 days' AND s."startTime" < u."createdAt" + INTERVAL '8 days') AS d7,
            EXISTS (SELECT 1 FROM "UserSession" s WHERE s."userId" = u.id AND s."startTime" >= u."createdAt" + INTERVAL '29 days' AND s."startTime" < u."createdAt" + INTERVAL '31 days') AS d30
          FROM "User" u WHERE u."deletedAt" IS NULL AND u."createdAt" >= ${weekStart} AND u."createdAt" < ${now}
        )
        SELECT week, COUNT(*)::bigint AS signups,
          COUNT(*) FILTER (WHERE "createdAt" <= ${new Date(now.getTime() - 2 * 86_400_000)})::bigint AS d1_eligible,
          COUNT(*) FILTER (WHERE "createdAt" <= ${new Date(
            now.getTime() - 2 * 86_400_000,
          )} AND d1)::bigint AS d1_retained,
          COUNT(*) FILTER (WHERE "createdAt" <= ${d7Cutoff})::bigint AS d7_eligible,
          COUNT(*) FILTER (WHERE "createdAt" <= ${d7Cutoff} AND d7)::bigint AS d7_retained,
          COUNT(*) FILTER (WHERE "createdAt" <= ${new Date(now.getTime() - 31 * 86_400_000)})::bigint AS d30_eligible,
          COUNT(*) FILTER (WHERE "createdAt" <= ${new Date(
            now.getTime() - 31 * 86_400_000,
          )} AND d30)::bigint AS d30_retained
        FROM eligible GROUP BY week ORDER BY week
      `,
      ],
    );

    const registrations = new Map(dailyRegistrations.map((row) => [row.day, count(row.value)]));
    const activity = new Map(dailyActivity.map((row) => [row.day, row]));
    const trend = Array.from({ length: days }, (_, index) => {
      const date = utcDay(
        new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - days + index + 1)),
      );
      const item = activity.get(date);
      return {
        date,
        registrations: registrations.get(date) ?? 0,
        active: count(item?.active ?? 0n),
        sessions: count(item?.sessions ?? 0n),
      };
    });

    return NextResponse.json({
      generatedAt: now.toISOString(),
      days,
      dimension,
      summary: {
        registered: count(registeredRows[0]?.value ?? 0n),
        active: count(activeRows[0]?.value ?? 0n),
        sessions: trend.reduce((sum, row) => sum + row.sessions, 0),
        d7: rate(d7Rows[0]?.retained ?? 0n, d7Rows[0]?.eligible ?? 0n),
      },
      trend,
      segments: segments.map((row) => ({
        label: row.label,
        users: count(row.users),
        active: count(row.active),
        sessions: count(row.sessions),
        activeRate: rate(row.active, row.users),
        sessionsPerActive: row.active > 0n ? Math.round((Number(row.sessions) / Number(row.active)) * 10) / 10 : null,
        durationMinutes:
          row.duration_sessions > 0n
            ? Math.round((Number(row.duration_seconds) / Number(row.duration_sessions) / 60) * 10) / 10
            : null,
        d7Rate: rate(row.d7_retained, row.d7_eligible),
        d7Eligible: count(row.d7_eligible),
      })),
      weekly: weekly.map((row) => ({
        week: row.week,
        signups: count(row.signups),
        d1: rate(row.d1_retained, row.d1_eligible),
        d7: rate(row.d7_retained, row.d7_eligible),
        d30: rate(row.d30_retained, row.d30_eligible),
        d1Eligible: count(row.d1_eligible),
        d7Eligible: count(row.d7_eligible),
        d30Eligible: count(row.d30_eligible),
      })),
    });
  } catch (error) {
    console.error('[admin-cohorts] Query failed', error);
    return NextResponse.json({ error: 'Cohort data is temporarily unavailable' }, { status: 503 });
  }
}
