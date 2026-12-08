import prisma from '@/lib/prisma/prisma';

type LatencyRow = {
  started_users: bigint | number;
  completed_users: bigint | number;
  median_hours: number | null;
  p95_hours: number | null;
};

export type OnboardingStepLatency = {
  periodDays: 30;
  startedUsers: number;
  completedUsers: number;
  medianHours: number | null;
  p95Hours: number | null;
  window: { start: string; end: string };
};

function roundedHours(value: number | null): number | null {
  return value !== null && Number.isFinite(value) && value >= 0 ? Math.round(value * 100) / 100 : null;
}

/** Cohort: users whose first onboarding start fell in the last 30 days. */
export async function getOnboardingStepLatency(now: Date = new Date()): Promise<OnboardingStepLatency> {
  const end = new Date(now);
  const start = new Date(end.getTime() - 30 * 24 * 60 * 60 * 1000);

  const [row] = await prisma.$queryRaw<LatencyRow[]>`
    WITH first_starts AS (
      SELECT "userId", MIN("timestamp") AS started_at
      FROM "UserLifecycleEvent"
      WHERE "eventType" = 'ONBOARDING_STARTED'
      GROUP BY "userId"
    ), starts AS (
      SELECT "userId", started_at
      FROM first_starts
      WHERE started_at >= ${start}
        AND started_at < ${end}
    ), pairs AS (
      SELECT s."userId", s.started_at, MIN(c."timestamp") AS completed_at
      FROM starts s
      JOIN "UserLifecycleEvent" c
        ON c."userId" = s."userId"
       AND c."eventType" = 'ONBOARDING_COMPLETED'
       AND c."timestamp" >= s.started_at
       AND c."timestamp" < ${end}
      GROUP BY s."userId", s.started_at
    )
    SELECT
      (SELECT COUNT(*) FROM starts)::bigint AS started_users,
      COUNT(*)::bigint AS completed_users,
      PERCENTILE_CONT(0.5) WITHIN GROUP (
        ORDER BY EXTRACT(EPOCH FROM (completed_at - started_at)) / 3600
      )::float AS median_hours,
      PERCENTILE_CONT(0.95) WITHIN GROUP (
        ORDER BY EXTRACT(EPOCH FROM (completed_at - started_at)) / 3600
      )::float AS p95_hours
    FROM pairs
  `;

  const startedUsers = Number(row?.started_users ?? 0);
  const completedUsers = Number(row?.completed_users ?? 0);
  if (
    !Number.isSafeInteger(startedUsers) ||
    !Number.isSafeInteger(completedUsers) ||
    startedUsers < 0 ||
    completedUsers < 0 ||
    completedUsers > startedUsers
  ) {
    throw new Error('Invalid onboarding latency counts');
  }

  const medianHours = completedUsers > 0 ? roundedHours(row?.median_hours ?? null) : null;
  const p95Hours = completedUsers > 0 ? roundedHours(row?.p95_hours ?? null) : null;
  if (completedUsers > 0 && (medianHours === null || p95Hours === null || p95Hours < medianHours)) {
    throw new Error('Invalid onboarding latency quantiles');
  }

  return {
    periodDays: 30,
    startedUsers,
    completedUsers,
    medianHours,
    p95Hours,
    window: { start: start.toISOString(), end: end.toISOString() },
  };
}
