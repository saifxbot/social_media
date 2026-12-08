import { config } from 'dotenv';
config({ path: '.env' });
config({ path: '.env.local', override: false });
import { createClient } from '@clickhouse/client';
import { PrismaClient } from '@prisma/client';
import { PrismaPg } from '@prisma/adapter-pg';

// ── Prisma ───────────────────────────────────────────────────────────────────
const adapter = new PrismaPg({ connectionString: process.env.DATABASE_URL });
const prisma = new PrismaClient({ adapter });

// ── ClickHouse ───────────────────────────────────────────────────────────────
const ch = createClient({
  url: process.env.CLICKHOUSE_HOST ?? 'http://localhost:8123',
  username: process.env.CLICKHOUSE_USER ?? 'default',
  password: process.env.CLICKHOUSE_PASSWORD ?? '',
  database: 'analytics',
});

// ── CLI args ─────────────────────────────────────────────────────────────────
// Usage:
//   node scripts/aggregate-user-metrics.mjs              → all users
//   node scripts/aggregate-user-metrics.mjs --userId=xxx → single user
const targetUserId = process.argv.find((a) => a.startsWith('--userId='))?.split('=')[1] ?? null;

console.log(`📊 aggregate-user-metrics  ${new Date().toISOString()}`);
if (targetUserId) console.log(`   ↳ targeting single user: ${targetUserId}`);

// ── Constants ────────────────────────────────────────────────────────────────
const WINDOW_DAYS = 30;
const SHORT_WINDOW_DAYS = 7;

// Must match THRESHOLDS.VIDEO_SKIP_SEC in src/lib/analytics-events.ts
const SKIP_SEC = 3;

const SESSION_QUICK_MAX_MIN = 5; // < 5 min  → quick
const SESSION_CASUAL_MAX_MIN = 20; // < 20 min → casual
const SESSION_DEEP_MAX_MIN = 60; // < 60 min → deep_dive  else → binge

const UPSERT_BATCH = 100;

// ── Helpers ──────────────────────────────────────────────────────────────────
function groupBy(arr, key) {
  const map = Object.create(null);
  for (const item of arr) {
    const k = item[key];
    if (map[k]) map[k].push(item);
    else map[k] = [item];
  }
  return map;
}

function avg(nums) {
  return nums.length ? nums.reduce((a, b) => a + b, 0) / nums.length : 0;
}

/** Shannon entropy normalised to 0–1 over a { category: watchSeconds } map. */
function shannonEntropy(secByCategory) {
  const total = Object.values(secByCategory).reduce((a, b) => a + b, 0);
  if (!total) return 0;
  const active = Object.values(secByCategory).filter((v) => v > 0);
  if (active.length <= 1) return 0;
  const H = active.reduce((sum, c) => {
    const p = c / total;
    return sum - p * Math.log2(p);
  }, 0);
  return H / Math.log2(active.length);
}

function classifySession(durationSec) {
  const m = durationSec / 60;
  if (m < SESSION_QUICK_MAX_MIN) return 'quick';
  if (m < SESSION_CASUAL_MAX_MIN) return 'casual';
  if (m < SESSION_DEEP_MAX_MIN) return 'deep_dive';
  return 'binge';
}

function round3(n) {
  return Math.round(n * 1000) / 1000;
}

// ── ClickHouse queries ────────────────────────────────────────────────────────

/**
 * Q1 — Video Watch Base
 * One row per (user_id, session_id, content_id, creator_id, event_date).
 * Extracts all fields needed for 7 of the 9 metrics.
 */
async function queryWatchBase(userId) {
  const userClause = userId ? 'AND user_id = {userId:String}' : '';
  const cfg = {
    query: `
      SELECT
        user_id,
        session_id,
        content_id,
        creator_id,
        anyIf(
          JSONExtractString(properties, 'content_category'),
          event_name IN ('VideoPlayStarted', 'VideoBounced', 'VideoProgressReached')
        )                                                                              AS category,
        toUInt8(anyIf(
          JSONExtractBool(properties, 'is_creator_followed'),
          event_name = 'VideoPlayStarted'
        ))                                                                             AS is_creator_followed,
        maxIf(
          JSONExtractFloat(properties, 'watched_sec'),
          event_name NOT IN ('VideoPlayStarted')
        )                                                                              AS max_watched_sec,
        maxIf(
          JSONExtractFloat(properties, 'completion_percent'),
          event_name NOT IN ('VideoPlayStarted')
        )                                                                              AS completion_pct,
        max(
          JSONExtractFloat(properties, 'video_duration_sec')
        )                                                                              AS duration_sec,
        toUInt8(maxIf(
          1,
          (event_name = 'VideoBounced'
              AND JSONExtractFloat(properties, 'watched_sec') < ${SKIP_SEC})
          OR (event_name = 'VideoSkipped'
              AND JSONExtractFloat(properties, 'watched_sec') < ${SKIP_SEC})
        ))                                                                             AS skipped_u3s,
        event_date
      FROM analytics.events
      WHERE event_name IN (
              'VideoPlayStarted', 'VideoAbandoned', 'VideoProgressReached',
              'VideoBounced', 'VideoSkipped'
            )
        AND event_date >= today() - ${WINDOW_DAYS}
        AND user_id IS NOT NULL
        ${userClause}
      GROUP BY user_id, session_id, content_id, creator_id, event_date
    `,
    format: 'JSONEachRow',
  };
  if (userId) cfg.query_params = { userId };
  const rs = await ch.query(cfg);
  return rs.json();
}

/**
 * Q2 — Interactions
 * Counts LikeAdded + CommentSubmitted + ShareInitiated per (user_id, session_id).
 * Used for Interaction Density denominator.
 * SubscriptionAdded intentionally excluded (one-time action, not per-video).
 */
async function queryInteractions(userId) {
  const userClause = userId ? 'AND user_id = {userId:String}' : '';
  const cfg = {
    query: `
      SELECT
        user_id,
        session_id,
        count()   AS interaction_count,
        event_date
      FROM analytics.events
      WHERE event_name IN ('LikeAdded', 'CommentSubmitted', 'ShareInitiated')
        AND event_date >= today() - ${WINDOW_DAYS}
        AND user_id IS NOT NULL
        ${userClause}
      GROUP BY user_id, session_id, event_date
    `,
    format: 'JSONEachRow',
  };
  if (userId) cfg.query_params = { userId };
  const rs = await ch.query(cfg);
  return rs.json();
}

/**
 * Q3 — Session Durations
 * One row per SessionEnded event. duration_sec property name matches
 * SessionEndedSchema in src/lib/analytics-events.ts.
 */
async function querySessionDurations(userId) {
  const userClause = userId ? 'AND user_id = {userId:String}' : '';
  const cfg = {
    query: `
      SELECT
        user_id,
        session_id,
        JSONExtractFloat(properties, 'duration_sec') AS duration_sec,
        event_date
      FROM analytics.events
      WHERE event_name = 'SessionEnded'
        AND event_date >= today() - ${WINDOW_DAYS}
        AND user_id IS NOT NULL
        ${userClause}
    `,
    format: 'JSONEachRow',
  };
  if (userId) cfg.query_params = { userId };
  const rs = await ch.query(cfg);
  return rs.json();
}

// ── Per-user metric computation ───────────────────────────────────────────────

function computeMetrics(watchRows, interRows, sessRows) {
  // Build 7-day cutoff as YYYY-MM-DD string (ClickHouse event_date format)
  const cutoff7d = new Date();
  cutoff7d.setDate(cutoff7d.getDate() - SHORT_WINDOW_DAYS);
  const cutoff7dStr = cutoff7d.toISOString().slice(0, 10);

  const watch7d = watchRows.filter((r) => r.event_date >= cutoff7dStr);
  const inter7d = interRows.filter((r) => r.event_date >= cutoff7dStr);
  // Session intent is 30d only (per design decision)

  // ── 1. Content Category Affinity ────────────────────────────────────────
  function affinity(rows) {
    const sums = {};
    for (const r of rows) {
      if (!r.category) continue;
      sums[r.category] = (sums[r.category] || 0) + Number(r.max_watched_sec || 0);
    }
    const total = Object.values(sums).reduce((a, b) => a + b, 0);
    if (!total) return null;
    const out = {};
    for (const [cat, sec] of Object.entries(sums)) {
      out[cat] = round3(sec / total);
    }
    return out;
  }

  // ── 2. Watch Completion Rate ─────────────────────────────────────────────
  function completionRate(rows) {
    const rates = rows
      .map((r) => {
        const duration = Number(r.duration_sec || 0);
        const watched = Number(r.max_watched_sec || 0);
        const completionPct = Number(r.completion_pct || 0);

        if (duration > 0) {
          return Math.min(Math.max(watched / duration, 0), 1.0);
        }

        if (completionPct > 0) {
          return Math.min(Math.max(completionPct / 100, 0), 1.0);
        }

        return null;
      })
      .filter((rate) => rate !== null);

    return round3(avg(rates));
  }

  // ── 3. Interaction Density (interactions per minute watched) ─────────────
  function density(wRows, iRows) {
    const totalWatchSec = wRows.reduce((a, r) => a + Number(r.max_watched_sec || 0), 0);
    const totalInteractions = iRows.reduce((a, r) => a + Number(r.interaction_count || 0), 0);
    if (!totalWatchSec) return 0;
    return round3(totalInteractions / (totalWatchSec / 60));
  }

  // ── 5. Creator Loyalty ───────────────────────────────────────────────────
  // Fraction of sessions whose dominant creator (most watch_sec) is the
  // user's overall top creator.
  function creatorLoyalty(rows) {
    if (!rows.length) return { loyalty: 0, topCreatorId: null };

    // Dominant creator per session
    const sessions = [...new Set(rows.map((r) => r.session_id))];
    const sessionDominant = {};
    for (const sid of sessions) {
      let bestCreator = null;
      let bestSec = -1;
      for (const r of rows) {
        if (r.session_id !== sid) continue;
        const sec = Number(r.max_watched_sec || 0);
        if (sec > bestSec) {
          bestSec = sec;
          bestCreator = r.creator_id;
        }
      }
      sessionDominant[sid] = bestCreator;
    }

    // Global top creator (highest total watch seconds across all rows)
    const creatorTotals = {};
    for (const r of rows) {
      if (!r.creator_id) continue;
      creatorTotals[r.creator_id] = (creatorTotals[r.creator_id] || 0) + Number(r.max_watched_sec || 0);
    }
    const topEntry = Object.entries(creatorTotals).sort((a, b) => b[1] - a[1])[0];
    const topCreatorId = topEntry?.[0] ?? null;

    if (!topCreatorId) return { loyalty: 0, topCreatorId: null };

    const withTop = sessions.filter((sid) => sessionDominant[sid] === topCreatorId).length;
    return { loyalty: round3(withTop / sessions.length), topCreatorId };
  }

  // ── 7. Content Diversity Score (Shannon entropy, normalised 0–1) ─────────
  function diversityScore(rows) {
    const sums = {};
    for (const r of rows) {
      if (!r.category) continue;
      sums[r.category] = (sums[r.category] || 0) + Number(r.max_watched_sec || 0);
    }
    return round3(shannonEntropy(sums));
  }

  // ── 8. Discovery Rate ────────────────────────────────────────────────────
  // Fraction of video plays where the creator was NOT followed.
  function discoveryRate(rows) {
    if (!rows.length) return 0;
    const n = rows.filter((r) => Number(r.is_creator_followed) === 0).length;
    return round3(n / rows.length);
  }

  // ── 9. Skip Rate ─────────────────────────────────────────────────────────
  // Fraction of plays that were skipped within SKIP_SEC seconds.
  // A play counts as a skip only if the early bounce/skip was the FINAL outcome:
  // skipped_u3s flags an early VideoBounced/VideoSkipped (<SKIP_SEC), but the user
  // may have kept watching the same video afterward. max_watched_sec is the furthest
  // point reached across the group's events, so we exclude rows where the user
  // ultimately watched past SKIP_SEC — otherwise an early bounce-then-resume is
  // mislabelled as a 100% skip.
  function skipRate(rows) {
    if (!rows.length) return 0;
    const n = rows.filter((r) => Number(r.skipped_u3s) === 1 && Number(r.max_watched_sec || 0) < SKIP_SEC).length;
    return round3(n / rows.length);
  }

  // ── 6. Session Intent (30d only) ─────────────────────────────────────────
  function sessionIntent(sRows) {
    if (!sRows.length) return { intent: null, distribution: null };
    const counts = { quick: 0, casual: 0, deep_dive: 0, binge: 0 };
    for (const s of sRows) {
      counts[classifySession(Number(s.duration_sec || 0))]++;
    }
    const total = sRows.length;
    const dist = {};
    for (const [k, v] of Object.entries(counts)) dist[k] = round3(v / total);
    const dominant = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0] ?? null;
    return { intent: dominant, distribution: dist };
  }

  // ── 4. Consumption Style (multi-label) ──────────────────────────────────
  function consumptionStyle(m30, dist) {
    const labels = [];
    const bingeShare = dist?.binge ?? 0;
    if (bingeShare > 0.2) labels.push('binge_watcher');
    if (m30.completionRate >= 0.75) labels.push('deep_viewer');
    if (m30.completionRate < 0.25 || m30.skipRate >= 0.3) labels.push('skimmer');
    if (m30.density >= 2.0) labels.push('social_viewer');
    if (m30.density < 0.1 && m30.completionRate < 0.5) labels.push('passive_consumer');
    if (m30.discoveryRate > 0.6) labels.push('discovery_seeker');
    if (m30.loyalty >= 0.7) labels.push('loyal_follower');
    return labels.length ? labels : ['passive_consumer'];
  }

  // ── Assemble ─────────────────────────────────────────────────────────────
  const loyalty30 = creatorLoyalty(watchRows);
  const loyalty7 = creatorLoyalty(watch7d);
  const { intent, distribution } = sessionIntent(sessRows);

  const m30 = {
    completionRate: completionRate(watchRows),
    skipRate: skipRate(watchRows),
    density: density(watchRows, interRows),
    discoveryRate: discoveryRate(watchRows),
    loyalty: loyalty30.loyalty,
  };

  return {
    categoryAffinity7d: affinity(watch7d),
    categoryAffinity30d: affinity(watchRows),
    watchCompletionRate7d: completionRate(watch7d),
    watchCompletionRate30d: m30.completionRate,
    interactionDensity7d: density(watch7d, inter7d),
    interactionDensity30d: m30.density,
    consumptionStyle: consumptionStyle(m30, distribution),
    creatorLoyalty7d: loyalty7.loyalty,
    creatorLoyalty30d: loyalty30.loyalty,
    topCreatorId: loyalty30.topCreatorId,
    sessionIntent: intent,
    sessionIntentDistribution: distribution,
    contentDiversityScore7d: diversityScore(watch7d),
    contentDiversityScore30d: diversityScore(watchRows),
    discoveryRate7d: discoveryRate(watch7d),
    discoveryRate30d: m30.discoveryRate,
    skipRate7d: skipRate(watch7d),
    skipRate30d: m30.skipRate,
  };
}

// ── Main ─────────────────────────────────────────────────────────────────────

async function run() {
  const t0 = Date.now();

  console.log('⏳ Querying ClickHouse (3 queries in parallel)…');
  const [watchBase, interactions, sessionDurations] = await Promise.all([
    queryWatchBase(targetUserId),
    queryInteractions(targetUserId),
    querySessionDurations(targetUserId),
  ]);
  console.log(
    `   watch rows: ${watchBase.length}  ` +
      `interaction rows: ${interactions.length}  ` +
      `session rows: ${sessionDurations.length}`,
  );

  const watchByUser = groupBy(watchBase, 'user_id');
  const interByUser = groupBy(interactions, 'user_id');
  const sessByUser = groupBy(sessionDurations, 'user_id');

  const userIds = Object.keys(watchByUser);
  console.log(`   Users to process: ${userIds.length}`);

  if (!userIds.length) {
    console.log('   Nothing to do — no watch events in the last 30 days.');
    await ch.close();
    await prisma.$disconnect();
    return;
  }

  let processed = 0;
  let errors = 0;

  for (let i = 0; i < userIds.length; i += UPSERT_BATCH) {
    const batch = userIds.slice(i, i + UPSERT_BATCH);
    const batchOps = [];

    const buildUpsert = (userId, metrics) =>
      prisma.userContentMetrics.upsert({
        where: { userId },
        create: { userId, ...metrics, computedAt: new Date() },
        update: { ...metrics, computedAt: new Date() },
      });

    for (const userId of batch) {
      try {
        const metrics = computeMetrics(watchByUser[userId] ?? [], interByUser[userId] ?? [], sessByUser[userId] ?? []);
        batchOps.push({ userId, metrics });
      } catch (err) {
        console.error(`\n   ❌ user ${userId}: ${err.message}`);
        errors++;
      }
    }

    if (batchOps.length) {
      try {
        await prisma.$transaction(batchOps.map(({ userId, metrics }) => buildUpsert(userId, metrics)));
        processed += batchOps.length;
      } catch {
        // One bad row (e.g. a ClickHouse user_id with no matching Postgres user)
        // shouldn't block every other user in the batch — retry one at a time.
        for (const { userId, metrics } of batchOps) {
          try {
            await buildUpsert(userId, metrics);
            processed++;
          } catch (err) {
            console.error(`\n   ❌ user ${userId}: ${err.message}`);
            errors++;
          }
        }
      }
    }
    process.stdout.write(`\r   ✅ ${processed} / ${userIds.length}`);
  }

  // Only a full, error-free run may advance the dashboard freshness watermark.
  if (!targetUserId && errors === 0) {
    await prisma.analyticsJobCompletion.upsert({
      where: { jobKey_dataThrough: { jobKey: 'user_metrics', dataThrough: new Date(t0) } },
      create: { jobKey: 'user_metrics', dataThrough: new Date(t0) },
      update: { completedAt: new Date() },
    });
  }

  await ch.close();
  await prisma.$disconnect();

  const elapsed = ((Date.now() - t0) / 1000).toFixed(1);
  console.log(`\n\n🎉 Done in ${elapsed}s — ${processed} updated, ${errors} errors.`);
}

run().catch((err) => {
  console.error('Fatal:', err);
  process.exit(1);
});
