import prisma from '@/lib/prisma/prisma';

const PERIOD_DAYS = 30;
const PERIOD_MS = PERIOD_DAYS * 24 * 60 * 60 * 1000;

type ActivationRow = {
  eligible_users: bigint | number | string;
  activated_users: bigint | number | string;
  median_seconds: number | string | null;
};

export type TimeToActivationMetric = {
  available: boolean;
  periodDays: 30;
  eligibleUsers: number;
  activatedUsers: number;
  medianSeconds: number | null;
  trackingStartedAt: string | null;
  window: { start: string; end: string };
};

function count(value: bigint | number | string): number {
  const result = Number(value);
  if (!Number.isSafeInteger(result) || result < 0) {
    throw new Error('Invalid activation count');
  }
  return result;
}

/** Signup cohort, not sessions: first persisted action after each user's signup. */
export async function getTimeToActivationMetric(now = new Date()): Promise<TimeToActivationMetric> {
  const rollingStart = new Date(now.getTime() - PERIOD_MS);
  const unavailable: TimeToActivationMetric = {
    available: false,
    periodDays: PERIOD_DAYS,
    eligibleUsers: 0,
    activatedUsers: 0,
    medianSeconds: null,
    trackingStartedAt: null,
    window: { start: rollingStart.toISOString(), end: now.toISOString() },
  };

  try {
    const tracking = await prisma.$queryRaw<{ startedAt: Date }[]>`
      SELECT "startedAt" FROM "AnalyticsMetricTracking"
      WHERE "metricKey" = 'time_to_activation'
    `;
    const startedAt = tracking[0]?.startedAt;
    if (!(startedAt instanceof Date) || !Number.isFinite(startedAt.getTime())) {
      return unavailable;
    }
    const start = new Date(Math.max(rollingStart.getTime(), startedAt.getTime()));
    const window = { start: start.toISOString(), end: now.toISOString() };
    if (start >= now) {
      return { ...unavailable, available: true, trackingStartedAt: startedAt.toISOString(), window };
    }

    const rows = await prisma.$queryRaw<ActivationRow[]>`
      SELECT
        COUNT(*)::bigint AS eligible_users,
        COUNT(a."userId") FILTER (
          WHERE a."activatedAt" >= u."createdAt"
            AND a."activatedAt" < ${now}
        )::bigint AS activated_users,
        percentile_cont(0.5) WITHIN GROUP (
          ORDER BY EXTRACT(EPOCH FROM (a."activatedAt" - u."createdAt"))
        ) FILTER (
          WHERE a."activatedAt" >= u."createdAt"
            AND a."activatedAt" < ${now}
        ) AS median_seconds
      FROM "User" u
      LEFT JOIN "UserActivation" a ON a."userId" = u.id
      WHERE u."createdAt" >= ${start}
        AND u."createdAt" < ${now}
        AND u."importSourceId" IS NULL
        AND u.role = 'USER'
    `;
    const row = rows[0];
    if (!row) throw new Error('Activation query returned no result');
    const eligibleUsers = count(row.eligible_users);
    const activatedUsers = count(row.activated_users);
    const seconds = row.median_seconds === null ? null : Number(row.median_seconds);
    if (
      activatedUsers > eligibleUsers ||
      (activatedUsers === 0 && seconds !== null) ||
      (activatedUsers > 0 && (seconds === null || !Number.isFinite(seconds) || seconds < 0))
    ) {
      throw new Error('Invalid activation result');
    }
    return {
      available: true,
      periodDays: PERIOD_DAYS,
      eligibleUsers,
      activatedUsers,
      medianSeconds: seconds === null ? null : Math.round(seconds * 10) / 10,
      trackingStartedAt: startedAt.toISOString(),
      window,
    };
  } catch (error) {
    console.error('[time-to-activation] Query unavailable:', error);
    return unavailable;
  }
}
