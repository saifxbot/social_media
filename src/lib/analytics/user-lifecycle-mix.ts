import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30 as const;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type LifecycleRow = {
  active_users: bigint | number | string;
  new_users: bigint | number | string;
  returning_users: bigint | number | string;
  resurrected_users: bigint | number | string;
};

export type UserLifecycleMix = {
  available: boolean;
  periodDays: 30;
  activeUsers: number;
  newUsers: number;
  returningUsers: number;
  resurrectedUsers: number;
  window: { start: string; end: string };
};

function count(value: LifecycleRow[keyof LifecycleRow]): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0) throw new Error('Invalid lifecycle count');
  return parsed;
}

/**
 * New = first recorded session in this window; returning = activity in the
 * preceding 30 days; resurrected = earlier history but no preceding-window
 * activity. The buckets are mutually exclusive and cover every active user.
 */
export async function getUserLifecycleMix(now: Date = new Date()): Promise<UserLifecycleMix> {
  const start = new Date(now.getTime() - PERIOD_MS);
  const previousStart = new Date(start.getTime() - PERIOD_MS);
  const unavailable: UserLifecycleMix = {
    available: false,
    periodDays: PERIOD_DAYS,
    activeUsers: 0,
    newUsers: 0,
    returningUsers: 0,
    resurrectedUsers: 0,
    window: { start: start.toISOString(), end: now.toISOString() },
  };

  try {
    const rows = await prisma.$queryRaw<LifecycleRow[]>`
      WITH current_active AS (
        SELECT DISTINCT s."userId"
        FROM "UserSession" s
        JOIN "User" u ON u.id = s."userId"
        WHERE s."startTime" >= ${start}
          AND s."startTime" < ${now}
          AND u.role = 'USER'
          AND u."importSourceId" IS NULL
      ), classified AS (
        SELECT
          CASE
            WHEN NOT EXISTS (
              SELECT 1 FROM "UserSession" older
              WHERE older."userId" = a."userId" AND older."startTime" < ${start}
            ) THEN 'new'
            WHEN EXISTS (
              SELECT 1 FROM "UserSession" previous
              WHERE previous."userId" = a."userId"
                AND previous."startTime" >= ${previousStart}
                AND previous."startTime" < ${start}
            ) THEN 'returning'
            ELSE 'resurrected'
          END AS lifecycle
        FROM current_active a
      )
      SELECT
        COUNT(*)::bigint AS active_users,
        COUNT(*) FILTER (WHERE lifecycle = 'new')::bigint AS new_users,
        COUNT(*) FILTER (WHERE lifecycle = 'returning')::bigint AS returning_users,
        COUNT(*) FILTER (WHERE lifecycle = 'resurrected')::bigint AS resurrected_users
      FROM classified
    `;
    const row = rows[0];
    if (!row) throw new Error('Lifecycle query returned no result');
    const activeUsers = count(row.active_users);
    const newUsers = count(row.new_users);
    const returningUsers = count(row.returning_users);
    const resurrectedUsers = count(row.resurrected_users);
    if (newUsers + returningUsers + resurrectedUsers !== activeUsers) {
      throw new Error('Lifecycle buckets do not cover the active population');
    }
    return {
      ...unavailable,
      available: true,
      activeUsers,
      newUsers,
      returningUsers,
      resurrectedUsers,
    };
  } catch (error) {
    console.error('[user-lifecycle-mix] Query unavailable:', error);
    return unavailable;
  }
}
