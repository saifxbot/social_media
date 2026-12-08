import {
  HEALTHY,
  PARALLEL_VIEWING,
  VIEWER_SLACK_SECONDS,
  dayNumber,
  realTimeCovers,
  sessionWatchCap,
  type HealthState,
  type Policy,
  type Tier,
  type WindowStats,
} from "./policy";

export interface VideoRow {
  id: string;
  box: string;
  path: string;
  size_bytes: number;
  duration_sec: number | null;
  content_type: string;
  published_at: number;
  tier: Tier;
  generation: number;
  r2_key: string | null;
  /** The file the R2 copy was made from; see CURRENT_SOURCE. */
  r2_source: string | null;
  tier_changed_at: number;
  demote_after: number | null;
  last_view_at: number | null;
  promote_failures: number;
  last_error: string | null;
  created_at: number;
  updated_at: number;
}

export interface VideoInput {
  id: string;
  box: string;
  path: string;
  sizeBytes: number;
  durationSec: number | null;
  contentType: string;
  publishedAt: number;
}

/** SQL for the registered file's identity, compared with r2_source (same format as migration 0002). */
const CURRENT_SOURCE = "box || '|' || size_bytes || '|' || path";

export function selectVideo(db: D1Database, id: string): D1PreparedStatement {
  return db.prepare("SELECT * FROM videos WHERE id = ?").bind(id);
}

export async function getVideo(db: D1Database, id: string): Promise<VideoRow | null> {
  return selectVideo(db, id).first<VideoRow>();
}

/** The video whose master file is at `path` on its box (how the app addresses videos). */
export async function getVideoByPath(db: D1Database, path: string): Promise<VideoRow | null> {
  return db.prepare("SELECT * FROM videos WHERE path = ? ORDER BY created_at LIMIT 1").bind(path).first<VideoRow>();
}

/**
 * Insert or update a video's metadata. In the same transaction, a hot video whose R2 copy is of
 * another file (new box, path or size) goes back to HostBrr; its copy is deleted after
 * `demoteAfter` and never brought back (cancelDemotion). Returns the stored row, whether it was
 * new, and whether a stale copy was retired.
 */
export async function upsertVideo(
  db: D1Database,
  input: VideoInput,
  now: number,
  demoteAfter: number,
): Promise<{ video: VideoRow; created: boolean; replacedCopy: boolean }> {
  const [previous, upserted, retired] = await db.batch([
    selectVideo(db, input.id),
    db
      .prepare(
        `INSERT INTO videos (id, box, path, size_bytes, duration_sec, content_type, published_at,
                             tier_changed_at, created_at, updated_at)
         VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?8)
         ON CONFLICT (id) DO UPDATE SET
           box = excluded.box, path = excluded.path, size_bytes = excluded.size_bytes,
           duration_sec = excluded.duration_sec, content_type = excluded.content_type,
           published_at = excluded.published_at, updated_at = excluded.updated_at
         RETURNING *`,
      )
      .bind(input.id, input.box, input.path, input.sizeBytes, input.durationSec, input.contentType, input.publishedAt, now),
    db
      .prepare(
        `UPDATE videos SET tier = 'demoting', demote_after = ?2, tier_changed_at = ?3, updated_at = ?3
         WHERE id = ?1 AND tier = 'hot' AND r2_source IS NOT ${CURRENT_SOURCE}
         RETURNING tier`,
      )
      .bind(input.id, demoteAfter, now),
  ]);
  const video = upserted?.results[0] as VideoRow | undefined;
  if (!video) throw new Error(`upsert of ${input.id} returned no row`);
  const replacedCopy = (retired?.results.length ?? 0) > 0;
  return {
    video: replacedCopy ? { ...video, tier: "demoting", demote_after: demoteAfter, tier_changed_at: now } : video,
    created: (previous?.results.length ?? 0) === 0,
    replacedCopy,
  };
}

/**
 * Register a video only if its id is not registered yet (first-watch registration of library
 * videos): one INSERT that does nothing on a conflict, so two app servers registering the same
 * video at the same moment still leave one row, and a video already registered (with its views,
 * tier and R2 copy) is never changed. Returns the stored row and whether this call created it.
 */
export async function insertVideoIfAbsent(
  db: D1Database,
  input: VideoInput,
  now: number,
): Promise<{ video: VideoRow; created: boolean }> {
  const inserted = await db
    .prepare(
      `INSERT INTO videos (id, box, path, size_bytes, duration_sec, content_type, published_at,
                           tier_changed_at, created_at, updated_at)
       VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?8, ?8)
       ON CONFLICT (id) DO NOTHING
       RETURNING *`,
    )
    .bind(input.id, input.box, input.path, input.sizeBytes, input.durationSec, input.contentType, input.publishedAt, now)
    .first<VideoRow>();
  if (inserted) return { video: inserted, created: true };
  const existing = await getVideo(db, input.id);
  if (!existing) throw new Error(`insert of ${input.id} returned no row`);
  return { video: existing, created: false };
}

export interface ProgressInput {
  sessionId: string;
  videoId: string;
  /** Viewer key (see viewerKey); playbacks without a viewer share one key (see api.ts). */
  viewer: string;
  /** Seconds actually played in this session so far, as reported by the player. */
  watched: number;
  /**
   * Cap the watching at the session's age, its first report being its start (app reports).
   * View tokens are capped by their issue time before this is called.
   */
  capBySessionAge: boolean;
  /** When a view token says this playback started (unix ms); starts the viewer's clock too. */
  startedAt?: number;
  /** Seconds after which the session counts as a meaningful view. */
  meaningfulAfter: number;
  /** Estimated HostBrr bytes per watched second (0 unless this playback streams from HostBrr). */
  bytesPerSecond: number;
  policy: Policy;
  now: number;
  windowStart: number;
}

type ProgressVideo = Pick<VideoRow, "tier" | "promote_failures" | "tier_changed_at" | "size_bytes" | "published_at">;

export type ProgressResult =
  | { status: "stale" } // a newer report for this session was already recorded
  | {
      status: "recorded";
      becameMeaningful: boolean;
      alreadyMeaningful: boolean;
      /** The view was meaningful but the viewer had used up today's views, so it didn't count. */
      viewerLimited: boolean;
      video: ProgressVideo | null;
      /** Window stats, counted only for a video they can still move (cold or demoting). */
      stats: WindowStats | null;
    };

/**
 * Record a progress report for one playback session. Each report only adds the seconds
 * played since the previous one, and a session becomes a meaningful view at most once.
 *
 * Reports come from players, so the seconds credited are capped: by the session's age (app
 * reports), and by what the viewer can still be credited today (grantWatchSeconds). Seconds
 * held back by a cap are credited by a later report once enough real time has passed.
 */
export async function recordProgress(db: D1Database, p: ProgressInput): Promise<ProgressResult> {
  const day = dayNumber(p.now);
  const [, , sessionResult, videoResult] = await db.batch([
    db
      .prepare(
        `INSERT OR IGNORE INTO view_sessions (session_id, created_at, video_id, watched, meaningful)
         VALUES (?1, ?2, ?3, 0, 0)`,
      )
      .bind(p.sessionId, p.now, p.videoId),
    db
      .prepare("INSERT OR IGNORE INTO viewer_days (viewer, day, first_at) VALUES (?1, ?2, ?3)")
      .bind(p.viewer, day, Math.min(p.now, p.startedAt ?? p.now)),
    db.prepare("SELECT created_at, watched, meaningful FROM view_sessions WHERE session_id = ?").bind(p.sessionId),
    db.prepare("SELECT tier, promote_failures, tier_changed_at, size_bytes, published_at FROM videos WHERE id = ?").bind(p.videoId),
  ]);
  const prev = sessionResult?.results[0] as { created_at: number; watched: number; meaningful: number } | undefined;
  if (!prev) return { status: "stale" };
  const video = (videoResult?.results[0] as ProgressVideo | undefined) ?? null;

  const reported = p.capBySessionAge ? Math.min(p.watched, sessionWatchCap(prev.created_at, p.now)) : p.watched;
  const wanted = Math.max(0, reported - prev.watched);
  const credit = wanted > 0 ? await grantWatchSeconds(db, p, day, wanted) : 0;
  const watched = prev.watched + credit;
  const alreadyMeaningful = prev.meaningful === 1;
  const becameMeaningful =
    !alreadyMeaningful &&
    watched >= p.meaningfulAfter &&
    (!p.capBySessionAge || realTimeCovers(prev.created_at, p.now, p.meaningfulAfter));

  // Claim this step: if another report for the session landed in between, it counted it.
  const claimed = await db
    .prepare(
      `UPDATE view_sessions SET watched = ?2, meaningful = ?3
       WHERE session_id = ?1 AND watched = ?4 AND meaningful = ?5`,
    )
    .bind(p.sessionId, watched, alreadyMeaningful || becameMeaningful ? 1 : 0, prev.watched, prev.meaningful)
    .run();
  if (claimed.meta.changes === 0) {
    if (credit > 0) {
      await db
        .prepare("UPDATE viewer_days SET credited = MAX(0, credited - ?3) WHERE viewer = ?1 AND day = ?2")
        .bind(p.viewer, day, credit)
        .run();
    }
    return { status: "stale" };
  }

  // Past the viewer's daily limit a meaningful view is still marked (so it isn't re-evaluated)
  // but counts toward nothing.
  const countsAsView = becameMeaningful && (await takeDailyView(db, p.viewer, day, p.policy.viewerDailyViews));
  const bytes = Math.round(credit * p.bytesPerSecond);
  const statements: D1PreparedStatement[] = [];
  if (bytes > 0 || countsAsView) {
    statements.push(
      db
        .prepare(
          `INSERT INTO view_counts (video_id, day, views, hostbrr_bytes) VALUES (?1, ?2, ?3, ?4)
           ON CONFLICT (video_id, day) DO UPDATE SET views = views + excluded.views,
                                                     hostbrr_bytes = hostbrr_bytes + excluded.hostbrr_bytes`,
        )
        .bind(p.videoId, day, countsAsView ? 1 : 0, bytes),
    );
  }
  if (countsAsView) {
    statements.push(
      db.prepare("INSERT OR IGNORE INTO view_viewers (video_id, viewer, day) VALUES (?1, ?2, ?3)").bind(p.videoId, p.viewer, day),
      db.prepare("UPDATE videos SET last_view_at = ?2 WHERE id = ?1").bind(p.videoId, p.now),
    );
  }
  // A hot video's views change nothing, so a popular video's reports don't each count its viewers.
  const decides = video?.tier === "cold" || video?.tier === "demoting";
  if (decides) statements.push(selectWindowStats(db, p.videoId, p.windowStart, p.policy.promoteMinViews));
  const results = statements.length > 0 ? await db.batch(statements) : [];
  return {
    status: "recorded",
    becameMeaningful,
    alreadyMeaningful,
    viewerLimited: becameMeaningful && !countsAsView,
    video,
    stats: decides ? toWindowStats(results.at(-1)?.results[0]) : null,
  };
}

/**
 * Credit up to `wanted` seconds to the viewer, within what they can still be credited today:
 * PARALLEL_VIEWING x the time since their first report plus VIEWER_SLACK_SECONDS, at most
 * viewerDailyWatchSeconds. Checked and spent in one statement (SET sees the row as it was), so
 * concurrent reports for many videos can't each spend the same allowance. Returns the grant.
 */
async function grantWatchSeconds(db: D1Database, p: ProgressInput, day: number, wanted: number): Promise<number> {
  const allowance = `MIN(?4, MAX(0, MIN(?5, (?6 - MIN(first_at, ?3)) / 1000.0 * ?7 + ?8) - credited))`;
  const row = await db
    .prepare(
      `UPDATE viewer_days SET first_at = MIN(first_at, ?3), last_grant = ${allowance}, credited = credited + ${allowance}
       WHERE viewer = ?1 AND day = ?2
       RETURNING last_grant`,
    )
    .bind(
      p.viewer,
      day,
      Math.min(p.now, p.startedAt ?? p.now),
      wanted,
      p.policy.viewerDailyWatchSeconds,
      p.now,
      PARALLEL_VIEWING,
      VIEWER_SLACK_SECONDS,
    )
    .first<{ last_grant: number }>();
  return row?.last_grant ?? 0;
}

/** Take one of the viewer's meaningful views for today, if any are left (one statement). */
async function takeDailyView(db: D1Database, viewer: string, day: number, limit: number): Promise<boolean> {
  const row = await db
    .prepare("UPDATE viewer_days SET views = views + 1 WHERE viewer = ?1 AND day = ?2 AND views < ?3 RETURNING views")
    .bind(viewer, day, limit)
    .first();
  return row !== null;
}

/**
 * Distinct viewers, meaningful views and estimated HostBrr bytes in the window. With
 * `viewerLimit`, viewers are only counted up to that many (all the promotion rule needs).
 */
function selectWindowStats(db: D1Database, videoId: string, windowStart: number, viewerLimit?: number): D1PreparedStatement {
  const viewers =
    viewerLimit === undefined
      ? "SELECT COUNT(DISTINCT viewer) FROM view_viewers WHERE video_id = ?1 AND day >= ?2"
      : "SELECT COUNT(*) FROM (SELECT DISTINCT viewer FROM view_viewers WHERE video_id = ?1 AND day >= ?2 LIMIT ?3)";
  const statement = db.prepare(
    `SELECT (${viewers}) AS viewers,
            (SELECT COALESCE(SUM(views), 0) FROM view_counts WHERE video_id = ?1 AND day >= ?2) AS views,
            (SELECT COALESCE(SUM(hostbrr_bytes), 0) FROM view_counts WHERE video_id = ?1 AND day >= ?2) AS hostbrr_bytes`,
  );
  return viewerLimit === undefined ? statement.bind(videoId, windowStart) : statement.bind(videoId, windowStart, viewerLimit);
}

function toWindowStats(row: unknown): WindowStats & { views: number } {
  const r = (row ?? {}) as { viewers?: number; views?: number; hostbrr_bytes?: number };
  return { viewers: r.viewers ?? 0, views: r.views ?? 0, hostbrrBytes: r.hostbrr_bytes ?? 0 };
}

/** Distinct viewers, meaningful views and estimated HostBrr bytes in the promotion window. */
export async function windowStats(db: D1Database, videoId: string, windowStart: number): Promise<WindowStats & { views: number }> {
  return toWindowStats(await selectWindowStats(db, videoId, windowStart).first());
}

/**
 * Reserve `bytes` of `day`'s promotion budget. One statement checks and adds, so concurrent
 * promotions can't all pass a check made before any of them was counted. Returns false
 * (reserving nothing) when the reservation would take the day past `limit` bytes.
 */
export async function reservePromotionBytes(db: D1Database, day: number, bytes: number, limit: number): Promise<boolean> {
  if (bytes > limit) return false;
  const row = await db
    .prepare(
      `INSERT INTO promotion_days (day, bytes) VALUES (?1, ?2)
       ON CONFLICT (day) DO UPDATE SET bytes = promotion_days.bytes + excluded.bytes
       WHERE promotion_days.bytes + excluded.bytes <= ?3
       RETURNING bytes`,
    )
    .bind(day, bytes, limit)
    .first<{ bytes: number }>();
  return row !== null;
}

/** Give back a reservation whose promotion didn't start. */
export async function releasePromotionBytes(db: D1Database, day: number, bytes: number): Promise<void> {
  await db.prepare("UPDATE promotion_days SET bytes = MAX(0, bytes - ?2) WHERE day = ?1").bind(day, bytes).run();
}

/**
 * Claim a cold video for promotion. With `maxHotBytes`, only while the videos already in R2 (or
 * being copied) plus this one stay within it, checked in the same statement. Returns the new
 * generation and the row's creation time, or null if the video wasn't cold or doesn't fit.
 */
export async function claimForPromotion(
  db: D1Database,
  videoId: string,
  now: number,
  maxHotBytes: number | null = null,
): Promise<{ generation: number; createdAt: number } | null> {
  const row = await db
    .prepare(
      `UPDATE videos SET tier = 'promoting', generation = generation + 1, last_error = NULL,
                         tier_changed_at = ?1, updated_at = ?1
       WHERE id = ?2 AND tier = 'cold'
         AND (?3 IS NULL OR size_bytes + (SELECT COALESCE(SUM(size_bytes), 0) FROM videos
                                          WHERE tier IN ('promoting', 'hot', 'demoting')) <= ?3)
       RETURNING generation, created_at`,
    )
    .bind(now, videoId, maxHotBytes)
    .first<{ generation: number; created_at: number }>();
  return row ? { generation: row.generation, createdAt: row.created_at } : null;
}

/**
 * Finish a promotion. The copy only becomes live if the file it was made from
 * is still the registered one; otherwise the video goes back to cold.
 */
export async function markHot(
  db: D1Database,
  videoId: string,
  generation: number,
  copied: { box: string; path: string; size: number; key: string },
  now: number,
): Promise<"hot" | "cold" | "gone"> {
  const same = "(size_bytes = ?3 AND box = ?4 AND path = ?5)";
  const row = await db
    .prepare(
      `UPDATE videos SET
         tier             = CASE WHEN ${same} THEN 'hot' ELSE 'cold' END,
         r2_key           = CASE WHEN ${same} THEN ?6 ELSE NULL END,
         r2_source        = CASE WHEN ${same} THEN ${CURRENT_SOURCE} ELSE NULL END,
         promote_failures = CASE WHEN ${same} THEN 0 ELSE promote_failures END,
         last_error       = CASE WHEN ${same} THEN NULL ELSE 'file changed during promotion' END,
         tier_changed_at = ?7, updated_at = ?7
       WHERE id = ?1 AND tier = 'promoting' AND generation = ?2
       RETURNING tier`,
    )
    .bind(videoId, generation, copied.size, copied.box, copied.path, copied.key, now)
    .first<{ tier: "hot" | "cold" }>();
  return row?.tier ?? "gone";
}

export async function markPromotionFailed(
  db: D1Database,
  videoId: string,
  generation: number,
  error: string,
  now: number,
): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE videos SET tier = 'cold', promote_failures = promote_failures + 1, last_error = ?3,
                         tier_changed_at = ?4, updated_at = ?4
       WHERE id = ?1 AND tier = 'promoting' AND generation = ?2`,
    )
    .bind(videoId, generation, error.slice(0, 500), now)
    .run();
  return result.meta.changes > 0;
}

/** Start serving a hot video from HostBrr again; its R2 copy is deleted after `demoteAfter`. */
export async function markDemoting(db: D1Database, videoId: string, demoteAfter: number, now: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE videos SET tier = 'demoting', demote_after = ?2, tier_changed_at = ?3, updated_at = ?3
       WHERE id = ?1 AND tier = 'hot'`,
    )
    .bind(videoId, demoteAfter, now)
    .run();
  return result.meta.changes > 0;
}

/**
 * A demoting video got popular again before its copy was deleted: serve it from R2 again,
 * unless the copy is of a file that has since been replaced.
 */
export async function cancelDemotion(db: D1Database, videoId: string, now: number): Promise<boolean> {
  const result = await db
    .prepare(
      `UPDATE videos SET tier = 'hot', demote_after = NULL, tier_changed_at = ?2, updated_at = ?2
       WHERE id = ?1 AND tier = 'demoting' AND r2_source = ${CURRENT_SOURCE}`,
    )
    .bind(videoId, now)
    .run();
  return result.meta.changes > 0;
}

/** The R2 copy of a hot video vanished: fall back to cold so it can be promoted again. */
export async function markCopyMissing(db: D1Database, videoId: string, key: string, now: number): Promise<void> {
  await db
    .prepare(
      `UPDATE videos SET tier = 'cold', r2_key = NULL, r2_source = NULL, last_error = 'R2 copy missing',
                         tier_changed_at = ?3, updated_at = ?3
       WHERE id = ?1 AND tier = 'hot' AND r2_key = ?2`,
    )
    .bind(videoId, key, now)
    .run();
}

/**
 * Forget a video, but only if it is registered for `path`: different files can map to the same
 * id (the app derives ids from file names), and deleting one must not take the other with it.
 */
export async function deleteVideo(
  db: D1Database,
  videoId: string,
  path: string,
): Promise<{ deleted: VideoRow } | "missing" | "other-path"> {
  const gone = "NOT EXISTS (SELECT 1 FROM videos WHERE id = ?1)";
  const [deleted, , , remaining] = await db.batch([
    db.prepare("DELETE FROM videos WHERE id = ?1 AND path = ?2 RETURNING *").bind(videoId, path),
    db.prepare(`DELETE FROM view_counts WHERE video_id = ?1 AND ${gone}`).bind(videoId),
    db.prepare(`DELETE FROM view_viewers WHERE video_id = ?1 AND ${gone}`).bind(videoId),
    db.prepare("SELECT 1 FROM videos WHERE id = ?1").bind(videoId),
  ]);
  const row = deleted?.results[0] as VideoRow | undefined;
  if (row) return { deleted: row };
  return (remaining?.results.length ?? 0) > 0 ? "other-path" : "missing";
}

// ---- settings ----

export type DeliveryMode = "auto" | "hostbrr" | "bunny";

export interface DeliveryState {
  mode: DeliveryMode;
  health: HealthState;
}

export function selectDeliverySettings(db: D1Database): D1PreparedStatement {
  return db.prepare("SELECT key, value FROM settings WHERE key IN ('delivery_mode', 'r2_health')");
}

export function parseDeliverySettings(rows: Array<{ key: string; value: string }>): DeliveryState {
  const state: DeliveryState = { mode: "auto", health: HEALTHY };
  for (const { key, value } of rows) {
    if (key === "delivery_mode" && isDeliveryMode(value)) state.mode = value;
    if (key === "r2_health") state.health = { ...HEALTHY, ...(JSON.parse(value) as Partial<HealthState>) };
  }
  return state;
}

export async function getDeliveryState(db: D1Database): Promise<DeliveryState> {
  const { results } = await selectDeliverySettings(db).all<{ key: string; value: string }>();
  return parseDeliverySettings(results);
}

export function isDeliveryMode(value: unknown): value is DeliveryMode {
  return value === "auto" || value === "hostbrr" || value === "bunny";
}

export async function putSetting(db: D1Database, key: string, value: string, now: number): Promise<void> {
  await db
    .prepare(
      `INSERT INTO settings (key, value, updated_at) VALUES (?1, ?2, ?3)
       ON CONFLICT (key) DO UPDATE SET value = excluded.value, updated_at = excluded.updated_at`,
    )
    .bind(key, value, now)
    .run();
}
