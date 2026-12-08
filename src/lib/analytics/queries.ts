import 'server-only';
import prisma from '@/lib/prisma/prisma';

/**
 * Get Daily Active Users (DAU)
 */
export async function getDAU(date: Date = new Date()) {
  const startOfDay = new Date(date);
  startOfDay.setHours(0, 0, 0, 0);

  const endOfDay = new Date(date);
  endOfDay.setHours(23, 59, 59, 999);

  const count = await prisma.userSession.groupBy({
    by: ['userId'],
    where: {
      startTime: {
        gte: startOfDay,
        lte: endOfDay,
      },
    },
  });

  return count.length;
}

/**
 * Get Weekly Active Users (WAU)
 */
export async function getWAU(date: Date = new Date()) {
  const startOfWeek = new Date(date);
  startOfWeek.setDate(startOfWeek.getDate() - 7);
  startOfWeek.setHours(0, 0, 0, 0);

  const count = await prisma.userSession.groupBy({
    by: ['userId'],
    where: {
      startTime: {
        gte: startOfWeek,
      },
    },
  });

  return count.length;
}

/**
 * Get Monthly Active Users (MAU)
 */
export async function getMAU(date: Date = new Date()) {
  const startOfMonth = new Date(date);
  startOfMonth.setDate(startOfMonth.getDate() - 30);
  startOfMonth.setHours(0, 0, 0, 0);

  const count = await prisma.userSession.groupBy({
    by: ['userId'],
    where: {
      startTime: {
        gte: startOfMonth,
      },
    },
  });

  return count.length;
}

export interface ActiveUserTrendPoint {
  date: string;
  dau: number;
  wau: number;
  mau: number;
}

/** Distinct signed-in users with a session in each UTC day / rolling 7 / rolling 30 days. */
export async function getActiveUserTrend(days: 7 | 30 | 90): Promise<ActiveUserTrendPoint[]> {
  const today = new Date();
  const end = new Date(Date.UTC(today.getUTCFullYear(), today.getUTCMonth(), today.getUTCDate() + 1));
  const first = new Date(end);
  first.setUTCDate(first.getUTCDate() - days);
  const historyStart = new Date(first);
  historyStart.setUTCDate(historyStart.getUTCDate() - 29);

  const rows = await prisma.$queryRaw<Array<{ date: string; dau: bigint; wau: bigint; mau: bigint }>>`
    WITH days AS (
      SELECT generate_series(${first.toISOString().slice(0, 10)}::date,
        ${new Date(end.getTime() - 86400000).toISOString().slice(0, 10)}::date,
        interval '1 day')::date AS day
    ), daily_users AS (
      SELECT DISTINCT "userId", "startTime"::date AS active_day
      FROM "UserSession"
      WHERE "startTime" >= ${historyStart} AND "startTime" < ${end}
    )
    SELECT days.day::text AS date,
      COUNT(DISTINCT "userId") FILTER (WHERE active_day = days.day) AS dau,
      COUNT(DISTINCT "userId") FILTER (WHERE active_day BETWEEN days.day - 6 AND days.day) AS wau,
      COUNT(DISTINCT "userId") AS mau
    FROM days
    LEFT JOIN daily_users ON active_day BETWEEN days.day - 29 AND days.day
    GROUP BY days.day
    ORDER BY days.day
  `;

  return rows.map((row) => ({
    date: row.date,
    dau: Number(row.dau),
    wau: Number(row.wau),
    mau: Number(row.mau),
  }));
}

/**
 * Get average session duration
 */
export async function getAvgSessionDuration(days: number = 7) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const result = await prisma.userSession.aggregate({
    where: {
      startTime: { gte: since },
      duration: { not: null, lte: 14400 }, // 4h cap; excludes runaway/never-closed sessions
    },
    _avg: {
      duration: true,
    },
  });

  return result._avg.duration || 0;
}

/**
 * Get top features by usage
 */
export async function getTopFeatures(limit: number = 10, days: number = 7) {
  const since = new Date();
  since.setDate(since.getDate() - days);

  const features = await prisma.featureUsageEvent.groupBy({
    by: ['feature'],
    where: {
      timestamp: { gte: since },
    },
    _count: {
      feature: true,
    },
    orderBy: {
      _count: {
        feature: 'desc',
      },
    },
    take: limit,
  });

  return features.map((f) => ({
    feature: f.feature,
    count: f._count.feature,
  }));
}

/**
 * Get at-risk users
 */
export async function getAtRiskUsers(limit: number = 50) {
  return await prisma.userEngagementMetrics.findMany({
    where: {
      isAtRisk: true,
      isChurned: false,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          name: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      riskScore: 'desc',
    },
    take: limit,
  });
}

/**
 * Get churned users
 */
export async function getChurnedUsers(limit: number = 50) {
  return await prisma.userEngagementMetrics.findMany({
    where: {
      isChurned: true,
    },
    include: {
      user: {
        select: {
          id: true,
          username: true,
          email: true,
          name: true,
          createdAt: true,
        },
      },
    },
    orderBy: {
      churnedAt: 'desc',
    },
    take: limit,
  });
}

/**
 * Get engagement trend over time
 */
export async function getEngagementTrend(days: number = 30) {
  if (!Number.isInteger(days) || days < 1 || days > 90) throw new Error('Invalid engagement trend window');
  const now = new Date();
  const end = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() + 1));
  const start = new Date(end);
  start.setUTCDate(start.getUTCDate() - days);

  const rows = await prisma.$queryRaw<Array<{ date: string; sessions: bigint; pageViews: bigint }>>`
    SELECT "startTime"::date::text AS date, COUNT(*) AS sessions,
      COALESCE(SUM("pageViews"), 0) AS "pageViews"
    FROM "UserSession"
    WHERE "startTime" >= ${start} AND "startTime" < ${end}
    GROUP BY "startTime"::date
    ORDER BY "startTime"::date
  `;
  const byDate = new Map(rows.map((row) => [row.date, row]));
  return Array.from({ length: days }, (_, index) => {
    const date = new Date(start);
    date.setUTCDate(date.getUTCDate() + index);
    const key = date.toISOString().slice(0, 10);
    const row = byDate.get(key);
    return { date: key, sessions: Number(row?.sessions ?? 0), pageViews: Number(row?.pageViews ?? 0) };
  });
}
