import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

const targetUserId = process.argv.find((a) => a.startsWith('--userId='))?.split('=')[1] ?? null;
console.log(`📊 aggregate-retention-metrics  ${new Date().toISOString()}`);
if (targetUserId) console.log(`   ↳ targeting single user: ${targetUserId}`);

const WINDOW_30D = 30;
const WINDOW_7D = 7;
const INACTIVITY_GAP_DAYS = 7;
const ONBOARDING_WINDOW_DAYS = 7;
const AT_RISK_DAYS = 7;
const CHURNED_DAYS = 30;
const DAY_MS = 1000 * 60 * 60 * 24;
const UPSERT_BATCH = 100;

async function recordRiskSnapshot() {
  const date = new Date(`${new Date().toISOString().slice(0, 10)}T00:00:00.000Z`);
  const count = await prisma.userEngagementMetrics.count({
    where: { isAtRisk: true, user: { deletedAt: null } },
  });
  await prisma.userAtRiskDailySnapshot.upsert({
    where: { date },
    create: { date, count },
    update: { count, computedAt: new Date() },
  });
}

// ── Helpers ──────────────────────────────────────────────────────────────────

function median(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

function round2(n) {
  return Math.round(n * 100) / 100;
}

function daysAgo(n) {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return d;
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  const t0 = Date.now();

  const userFilter = targetUserId ? { id: targetUserId } : {};

  // Fetch users with their signup date
  const users = await prisma.user.findMany({
    where: userFilter,
    select: { id: true, createdAt: true },
  });
  console.log(`   Users to process: ${users.length}`);

  if (!users.length) {
    console.log('   Nothing to do.');
    if (!targetUserId) {
      await prisma.analyticsJobCompletion.upsert({
        where: { jobKey_dataThrough: { jobKey: 'retention_metrics', dataThrough: new Date(t0) } },
        create: { jobKey: 'retention_metrics', dataThrough: new Date(t0) },
        update: { completedAt: new Date() },
      });
      await recordRiskSnapshot();
    }
    await prisma.$disconnect();
    return;
  }

  const userIds = users.map((u) => u.id);
  const signupById = Object.fromEntries(users.map((u) => [u.id, u.createdAt]));

  const since30d = daysAgo(WINDOW_30D);
  const since7d = daysAgo(WINDOW_7D);

  // Fetch sessions (last 30d), lifecycle events, and last interactions in parallel
  console.log('⏳ Fetching Postgres data…');
  const [sessions, lifecycleEvents, lastSessionRows, lastInteractionRows] = await Promise.all([
    // All sessions in last 30d for target users
    prisma.userSession.findMany({
      where: { userId: { in: userIds }, startTime: { gte: since30d } },
      select: { userId: true, startTime: true, endTime: true },
      orderBy: { startTime: 'asc' },
    }),

    // Onboarding lifecycle events
    prisma.userLifecycleEvent.findMany({
      where: {
        userId: { in: userIds },
        eventType: 'ONBOARDING_COMPLETED',
      },
      select: { userId: true, timestamp: true },
    }),

    // True last-session time per user, with NO time window — a user inactive
    // 45+ days would have zero rows in the 30d `sessions` fetch above, so
    // churn/at-risk detection needs this unbounded lookup instead.
    // NOTE: using raw SQL here (not prisma.userSession.groupBy) — groupBy's
    // _max aggregation was verified to return incorrect values against this
    // adapter setup; raw SQL MAX()/GROUP BY was independently confirmed
    // correct via direct psql query.
    prisma.$queryRaw`
      SELECT "userId", MAX("startTime") AS "lastSession"
      FROM "UserSession"
      WHERE "userId" = ANY(${userIds}::text[])
      GROUP BY "userId"
    `,

    // True last-interaction (any type) per user, with NO time window — needed
    // because a genuinely inactive user's last interaction may predate the
    // 30d window entirely, same reasoning as lastSessionRows above.
    prisma.$queryRaw`
      SELECT DISTINCT ON ("userId") "userId", interaction, timestamp
      FROM "ContentInteraction"
      WHERE "userId" = ANY(${userIds}::text[])
      ORDER BY "userId", timestamp DESC
    `,
  ]);

  // Group by userId
  const sessionsByUser = {};
  for (const s of sessions) {
    if (!sessionsByUser[s.userId]) sessionsByUser[s.userId] = [];
    sessionsByUser[s.userId].push(s);
  }

  const onboardingByUser = {};
  for (const e of lifecycleEvents) {
    // Keep earliest completion per user
    if (!onboardingByUser[e.userId] || e.timestamp < onboardingByUser[e.userId]) {
      onboardingByUser[e.userId] = e.timestamp;
    }
  }

  const lastActiveByUser = Object.fromEntries(
    lastSessionRows.filter((r) => r.lastSession).map((r) => [r.userId, r.lastSession]),
  );

  const lastInteractionByUser = Object.fromEntries(lastInteractionRows.map((r) => [r.userId, r.interaction]));

  const now = new Date();

  // ── Compute metrics per user ──────────────────────────────────────────────
  let processed = 0;
  let errors = 0;

  for (let i = 0; i < userIds.length; i += UPSERT_BATCH) {
    const batch = userIds.slice(i, i + UPSERT_BATCH);
    const ops = [];

    for (const userId of batch) {
      try {
        const userSessions = sessionsByUser[userId] ?? [];
        const signupDate = signupById[userId];

        // Sessions in each window
        const sessions30d = userSessions; // already filtered to 30d
        const sessions7d = userSessions.filter((s) => s.startTime >= since7d);

        // 1. Session frequency (avg sessions/day)
        const sessionFrequency7d = round2(sessions7d.length / WINDOW_7D);
        const sessionFrequency30d = round2(sessions30d.length / WINDOW_30D);

        // 2. Median hours between consecutive sessions
        const gaps = [];
        for (let j = 1; j < sessions30d.length; j++) {
          const gapMs = sessions30d[j].startTime - sessions30d[j - 1].startTime;
          gaps.push(gapMs / (1000 * 60 * 60)); // convert to hours
        }
        const medianTimeBetweenSessionsHours = round2(median(gaps));

        // 3. Onboarding completion days (from signup, within exact 7-day window)
        let onboardingCompletionDays = null;
        const completedAt = onboardingByUser[userId];
        if (completedAt) {
          const diffMs = completedAt.getTime() - signupDate.getTime();

          if (diffMs >= 0 && diffMs <= ONBOARDING_WINDOW_DAYS * DAY_MS) {
            onboardingCompletionDays = Math.floor(diffMs / DAY_MS);
          }
        }

        // 4. Churn / at-risk scoring
        //    lastActive falls back to signup date for a user who never had a
        //    session at all, so a dormant-since-signup user is correctly
        //    scored as inactive rather than defaulting to "active".
        const lastActiveAt = lastActiveByUser[userId] ?? signupDate;
        const daysSinceLastActive = Math.max(0, Math.floor((now.getTime() - lastActiveAt.getTime()) / DAY_MS));
        const isAtRisk = daysSinceLastActive >= AT_RISK_DAYS;
        const isChurned = daysSinceLastActive >= CHURNED_DAYS;
        // Store the date they actually crossed the churn threshold (not "now"),
        // so this stays stable across daily re-runs instead of drifting forward.
        const churnedAt = isChurned ? new Date(lastActiveAt.getTime() + CHURNED_DAYS * DAY_MS) : null;

        // riskScore (0-100): weighted from data we already compute here —
        // no invented signals. 60% inactivity-based, 40% frequency-decline-based.
        const inactivityComponent = Math.min(daysSinceLastActive / CHURNED_DAYS, 1) * 60;
        let declineComponent;
        if (sessionFrequency30d > 0) {
          declineComponent = Math.max(0, 1 - sessionFrequency7d / sessionFrequency30d) * 40;
        } else {
          // No sessions at all in the 30d window is itself a full decline signal.
          declineComponent = 40;
        }
        const riskScore = Math.min(100, Math.round(inactivityComponent + declineComponent));

        // 5. Last event before a 7-day inactivity gap
        //
        //    Previous approach scanned for gaps between two sessions that
        //    BOTH fell inside the 30d window — which structurally could
        //    never catch the common real case of "went quiet and simply
        //    hasn't returned yet" (that user only has ONE session in the
        //    30d window, so there's nothing to compare it against).
        //
        //    Correct definition: if this user is currently inactive
        //    (daysSinceLastActive >= INACTIVITY_GAP_DAYS), their most
        //    recent interaction (unbounded, not 30d-windowed) IS by
        //    definition the last thing they did before going quiet.
        const lastEventBeforeInactive =
          daysSinceLastActive >= INACTIVITY_GAP_DAYS ? lastInteractionByUser[userId] ?? null : null;

        ops.push(
          prisma.userEngagementMetrics.upsert({
            where: { userId },
            create: {
              userId,
              sessionFrequency7d,
              sessionFrequency30d,
              medianTimeBetweenSessionsHours,
              onboardingCompletionDays,
              lastEventBeforeInactive,
              lastActiveAt,
              daysSinceLastActive,
              isAtRisk,
              isChurned,
              riskScore,
              churnedAt,
            },
            update: {
              sessionFrequency7d,
              sessionFrequency30d,
              medianTimeBetweenSessionsHours,
              onboardingCompletionDays,
              lastEventBeforeInactive,
              lastActiveAt,
              daysSinceLastActive,
              isAtRisk,
              isChurned,
              riskScore,
              churnedAt,
            },
          }),
        );
      } catch (err) {
        console.error(`\n   ❌ user ${userId}: ${err.message}`);
        errors++;
      }
    }

    if (ops.length) await prisma.$transaction(ops);
    processed += ops.length;
    process.stdout.write(`\r   ✅ ${processed} / ${userIds.length}`);
  }

  // A partial batch is not a completed dashboard refresh.
  if (!targetUserId && errors === 0) {
    await prisma.analyticsJobCompletion.upsert({
      where: { jobKey_dataThrough: { jobKey: 'retention_metrics', dataThrough: new Date(t0) } },
      create: { jobKey: 'retention_metrics', dataThrough: new Date(t0) },
      update: { completedAt: new Date() },
    });
    await recordRiskSnapshot();
  }

  await prisma.$disconnect();

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n\n🎉 Done in ${elapsed}s — ${processed} updated, ${errors} errors.`);
}

run().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
