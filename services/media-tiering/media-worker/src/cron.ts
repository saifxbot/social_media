// Scheduled jobs.
//   every minute:      R2 health probe (drives automatic Bunny/HostBrr fallback)
//   every 15 minutes:  demote idle hot videos, delete expired R2 copies,
//                      recover stuck promotions, prune view bookkeeping

import { getPolicy } from "./config";
import { getDeliveryState, markPromotionFailed, putSetting } from "./db";
import { log, logError } from "./http";
import { DAY_MS, dayNumber, demotionGraceMs, nextHealth, type HealthState } from "./policy";
import { promoteInstanceId } from "./promote";

export const HEALTH_CRON = "* * * * *";
export const MAINTENANCE_CRON = "*/15 * * * *";

const CANARY_KEY = "_health/canary";
const PROBE_TIMEOUT_MS = 5000;
const BATCH = 500;
/** A promotion with no progress for this long is checked against its Workflow. */
const STUCK_PROMOTION_MS = 2 * 3_600_000;
/** A promotion still running after this long is cancelled. */
const ABANDON_PROMOTION_MS = 24 * 3_600_000;

export async function runScheduled(controller: ScheduledController, env: Env): Promise<void> {
  if (controller.cron === HEALTH_CRON) {
    await checkR2Health(env, Date.now());
    return;
  }
  const now = Date.now();
  // Independent jobs: one failing must not stop the others.
  const jobs = await Promise.allSettled([
    demoteIdleVideos(env, now),
    deleteExpiredCopies(env, now),
    recoverStuckPromotions(env, now),
    pruneViewData(env, now),
  ]);
  for (const job of jobs) {
    if (job.status === "rejected") logError("maintenance_job_failed", job.reason);
  }
}

// ---- health ----

export async function checkR2Health(env: Env, now: number): Promise<HealthState> {
  const ok = await probeR2(env);
  const { health: prev } = await getDeliveryState(env.DB);
  const next = nextHealth(prev, ok, now);
  await putSetting(env.DB, "r2_health", JSON.stringify(next), now);
  if (next.degraded !== prev.degraded) {
    log(next.degraded ? "r2_degraded" : "r2_recovered", { failures: next.failures, successes: next.successes });
  }
  return next;
}

async function probeR2(env: Env): Promise<boolean> {
  try {
    const probe = (async () => {
      if ((await env.MEDIA.head(CANARY_KEY)) === null) await env.MEDIA.put(CANARY_KEY, "ok");
      return true;
    })();
    const timeout = scheduler.wait(PROBE_TIMEOUT_MS).then(() => {
      throw new Error(`R2 probe timed out after ${PROBE_TIMEOUT_MS} ms`);
    });
    return await Promise.race([probe, timeout]);
  } catch (err) {
    logError("r2_probe_failed", err);
    return false;
  }
}

// ---- demotion ----

/** Hot videos that are no longer recent and haven't had a meaningful view lately. */
export async function demoteIdleVideos(env: Env, now: number): Promise<number> {
  const policy = getPolicy(env);
  const { results } = await env.DB.prepare(
    `UPDATE videos SET tier = 'demoting', demote_after = ?1, tier_changed_at = ?2, updated_at = ?2
     WHERE id IN (
       SELECT id FROM videos
       WHERE tier = 'hot'
         AND published_at < ?3
         AND MAX(COALESCE(last_view_at, 0), tier_changed_at) < ?4
       LIMIT ${BATCH})
     RETURNING id`,
  )
    .bind(now + demotionGraceMs(policy), now, now - policy.recentDays * DAY_MS, now - policy.demoteIdleDays * DAY_MS)
    .all<{ id: string }>();
  if (results.length) log("videos_demoting", { count: results.length, ids: results.map((r) => r.id).slice(0, 50) });
  return results.length;
}

/** Delete R2 copies whose grace period ended, and mark those videos cold. */
export async function deleteExpiredCopies(env: Env, now: number): Promise<number> {
  const { results: due } = await env.DB.prepare(
    `SELECT id, generation, r2_key FROM videos WHERE tier = 'demoting' AND demote_after <= ? LIMIT ${BATCH}`,
  )
    .bind(now)
    .all<{ id: string; generation: number; r2_key: string | null }>();
  if (!due.length) return 0;

  // Flip rows first and only delete copies whose row actually flipped; a
  // video that became popular again in the meantime keeps its copy.
  const flipped = await env.DB.batch(
    due.map((v) =>
      env.DB.prepare(
        `UPDATE videos SET tier = 'cold', r2_key = NULL, r2_source = NULL, demote_after = NULL,
                           tier_changed_at = ?1, updated_at = ?1
         WHERE id = ?2 AND tier = 'demoting' AND generation = ?3 AND demote_after <= ?1
         RETURNING id`,
      ).bind(now, v.id, v.generation),
    ),
  );
  const keys = due.filter((v, i) => v.r2_key && flipped[i]?.results.length).map((v) => v.r2_key as string);
  for (let i = 0; i < keys.length; i += 1000) await env.MEDIA.delete(keys.slice(i, i + 1000));
  if (keys.length) log("r2_copies_deleted", { count: keys.length });
  return keys.length;
}

// ---- stuck promotions ----

export async function recoverStuckPromotions(env: Env, now: number): Promise<number> {
  const { results } = await env.DB.prepare(
    "SELECT id, generation, created_at, tier_changed_at FROM videos WHERE tier = 'promoting' AND tier_changed_at < ? LIMIT 100",
  )
    .bind(now - STUCK_PROMOTION_MS)
    .all<{ id: string; generation: number; created_at: number; tier_changed_at: number }>();

  let recovered = 0;
  for (const video of results) {
    const instanceId = await promoteInstanceId(video.id, video.created_at, video.generation);
    let status: string;
    try {
      const instance = await env.PROMOTE.get(instanceId);
      status = (await instance.status()).status;
      if (now - video.tier_changed_at > ABANDON_PROMOTION_MS && !isFinished(status)) {
        await instance.terminate();
        status = "terminated (abandoned)";
      }
    } catch (err) {
      // No such instance: the Workflow was never created or has been purged.
      status = `missing (${err instanceof Error ? err.message : String(err)})`;
    }
    if (isFinished(status) || status.startsWith("missing")) {
      const reset = await markPromotionFailed(
        env.DB,
        video.id,
        video.generation,
        `copy workflow ended without finishing: ${status}`,
        now,
      );
      if (reset) recovered++;
    }
  }
  if (recovered) log("stuck_promotions_reset", { count: recovered });
  return recovered;
}

function isFinished(status: string): boolean {
  return status === "complete" || status === "errored" || status.startsWith("terminated");
}

// ---- bookkeeping ----

const PRUNE_BATCH = 5000;
/** Batches per table per run: up to 400,000 rows every 15 minutes, millions a day. */
const PRUNE_ROUNDS = 80;

/** Delete in batches until a batch comes back short (or PRUNE_ROUNDS), so pruning keeps up. */
async function deleteInBatches(statement: D1PreparedStatement): Promise<void> {
  for (let round = 0; round < PRUNE_ROUNDS; round++) {
    const { meta } = await statement.run();
    if (meta.changes < PRUNE_BATCH) return;
  }
}

export async function pruneViewData(env: Env, now: number): Promise<void> {
  const policy = getPolicy(env);
  const oldestDay = dayNumber(now) - policy.promoteWindowDays - 1;
  const oldestSession = now - policy.playbackTtlSeconds * 1000 - DAY_MS;
  await Promise.all([
    deleteInBatches(
      env.DB.prepare(
        `DELETE FROM view_counts WHERE (video_id, day) IN (
           SELECT video_id, day FROM view_counts WHERE day < ? LIMIT ${PRUNE_BATCH})`,
      ).bind(oldestDay),
    ),
    deleteInBatches(
      env.DB.prepare(
        `DELETE FROM view_viewers WHERE (video_id, viewer, day) IN (
           SELECT video_id, viewer, day FROM view_viewers WHERE day < ? LIMIT ${PRUNE_BATCH})`,
      ).bind(oldestDay),
    ),
    deleteInBatches(
      env.DB.prepare(
        `DELETE FROM view_sessions WHERE session_id IN (
           SELECT session_id FROM view_sessions WHERE created_at < ? LIMIT ${PRUNE_BATCH})`,
      ).bind(oldestSession),
    ),
    // Per-viewer limits only look at today; promotion budgets are kept a month for reference.
    deleteInBatches(
      env.DB.prepare(
        `DELETE FROM viewer_days WHERE (viewer, day) IN (
           SELECT viewer, day FROM viewer_days WHERE day < ? LIMIT ${PRUNE_BATCH})`,
      ).bind(dayNumber(now) - 1),
    ),
    env.DB.prepare("DELETE FROM promotion_days WHERE day < ?").bind(dayNumber(now) - 31).run(),
  ]);
}
