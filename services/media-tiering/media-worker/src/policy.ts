// Tiering rules. Pure functions so they can be unit-tested without bindings.

export const DAY_MS = 86_400_000;
const HOUR_MS = 3_600_000;

export interface Policy {
  /** Distinct viewers with a meaningful view that promote a cold video... */
  promoteMinViews: number;
  /** ...within this many days (also the window for the bandwidth rule). */
  promoteWindowDays: number;
  /**
   * Also promote once the bytes streamed from HostBrr in the window reach this many times
   * the file size, however few viewers that took (0 turns the rule off).
   */
  promoteBytesFactor: number;
  meaningfulSeconds: number;
  meaningfulFraction: number;
  /** Videos published within this many days are "recent"... */
  recentDays: number;
  /** ...and go to R2 at their first meaningful view, on registration, or only by the other rules ('off', the storage plan). */
  recentPromotion: RecentPromotion;
  demoteIdleDays: number;
  playbackTtlSeconds: number;
  /** Meaningful views per viewer and UTC day that count toward promotion. */
  viewerDailyViews: number;
  /** Seconds of watching per viewer and UTC day that count toward promotion. */
  viewerDailyWatchSeconds: number;
  /** GB the automatic rules may copy to R2 per UTC day (0 = no limit). */
  dailyPromotionGB: number;
  /** GB of videos the automatic rules may keep in R2 at once (0 = no limit). */
  maxHotGB: number;
}

export type RecentPromotion = "view" | "upload" | "off";

export type PromotionReason = "recent" | "views" | "bandwidth" | "manual";

export type Tier = "cold" | "promoting" | "hot" | "demoting";

export function dayNumber(ms: number): number {
  return Math.floor(ms / DAY_MS);
}

/** First UTC day included in the rolling promotion window (today counts as day 1). */
export function windowStartDay(policy: Policy, now: number): number {
  return dayNumber(now) - policy.promoteWindowDays + 1;
}

/** Whole seconds of actual playback after which a view counts as meaningful. */
export function meaningfulAfterSeconds(policy: Policy, durationSec: number | null): number {
  if (!durationSec || durationSec <= 0) return policy.meaningfulSeconds;
  return Math.max(1, Math.min(policy.meaningfulSeconds, Math.ceil(durationSec * policy.meaningfulFraction)));
}

/** How often the player reports progress while streaming from HostBrr (feeds the bandwidth rule). */
export const PROGRESS_INTERVAL_SECONDS = 60;

export interface WindowStats {
  /** Distinct viewers with a meaningful view in the promotion window. */
  viewers: number;
  /** Estimated bytes streamed from HostBrr in the promotion window. */
  hostbrrBytes: number;
}

/**
 * The design's promotion trigger: enough distinct viewers, or enough HostBrr bandwidth
 * ("3 meaningful views or a bandwidth threshold"). A recent video needs only one viewer
 * when recentPromotion is "view".
 */
export function shouldPromote(
  policy: Policy,
  stats: WindowStats,
  sizeBytes: number,
  recent = false,
): Exclude<PromotionReason, "manual"> | null {
  if (recent && policy.recentPromotion === "view" && stats.viewers >= 1) return "recent";
  if (stats.viewers >= policy.promoteMinViews) return "views";
  if (policy.promoteBytesFactor > 0 && stats.hostbrrBytes >= policy.promoteBytesFactor * sizeBytes) return "bandwidth";
  return null;
}

/**
 * Whether a video gets recentPromotion's special treatment (never with "off"). Demotion protection
 * doesn't depend on this: cron.ts demoteIdleVideos uses recentDays directly.
 */
export function isRecent(policy: Policy, publishedAt: number, now: number): boolean {
  return policy.recentPromotion !== "off" && now - publishedAt < policy.recentDays * DAY_MS;
}

/** Whether a video goes to R2 as soon as it is registered (and is retried on play). */
export function promotesOnUpload(policy: Policy, publishedAt: number, now: number): boolean {
  return policy.recentPromotion === "upload" && isRecent(policy, publishedAt, now);
}

// ---- abuse limits on reported watching ----

// A viewer is credited at most PARALLEL_VIEWING seconds of watching per second of real time
// since their first report that day (two videos at once), plus VIEWER_SLACK_SECONDS, and at most
// viewerDailyWatchSeconds a day. db.ts applies this in one statement (see grantWatchSeconds).
export const PARALLEL_VIEWING = 2;
export const VIEWER_SLACK_SECONDS = 30;
/** Clock and reporting slack on a single playback session's elapsed time. */
export const SESSION_SLACK_SECONDS = 5;
/** Players send a session's first report after this much playback (the app's watcher does). */
export const FIRST_REPORT_AFTER_SECONDS = 2;

/** Most seconds a playback session can have watched, `startedAt` being its first report. */
export function sessionWatchCap(startedAt: number, now: number): number {
  return Math.max(0, now - startedAt) / 1000 + SESSION_SLACK_SECONDS;
}

/**
 * Whether real time covers a meaningful view: the session has existed long enough, counting the
 * playback before its first report. The slack alone never makes a view meaningful.
 */
export function realTimeCovers(startedAt: number, now: number, meaningfulAfter: number): boolean {
  return Math.max(0, now - startedAt) / 1000 + FIRST_REPORT_AFTER_SECONDS >= meaningfulAfter;
}

/** Bytes the automatic rules may copy to R2 per UTC day, or null without a limit. */
export function dailyPromotionBytes(policy: Policy): number | null {
  return policy.dailyPromotionGB > 0 ? Math.floor(policy.dailyPromotionGB * 1e9) : null;
}

/** Bytes of videos the automatic rules may keep in R2 at once, or null without a limit. */
export function maxHotBytes(policy: Policy): number | null {
  return policy.maxHotGB > 0 ? Math.floor(policy.maxHotGB * 1e9) : null;
}

/** Wait after a failed copy before trying again automatically: 1h, 2h, 4h ... capped at 24h. */
export function promotionCooldownMs(failures: number): number {
  if (failures <= 0) return 0;
  return Math.min(2 ** (failures - 1), 24) * HOUR_MS;
}

export function canAutoPromote(
  video: { tier: Tier; promote_failures: number; tier_changed_at: number },
  now: number,
): boolean {
  return video.tier === "cold" && now - video.tier_changed_at >= promotionCooldownMs(video.promote_failures);
}

/**
 * How long a demoted R2 copy is kept before deletion. It must outlive every
 * playback URL already handed out, or those viewers would break mid-video.
 */
export function demotionGraceMs(policy: Policy): number {
  return policy.playbackTtlSeconds * 1000 + HOUR_MS;
}

// R2 health: degrade after a few consecutive failed probes, recover only after
// a sustained run of good ones so a flapping bucket doesn't bounce traffic.
export const HEALTH_FAIL_AFTER = 3;
export const HEALTH_RECOVER_AFTER = 10;

export interface HealthState {
  degraded: boolean;
  failures: number;
  successes: number;
  changedAt: number;
}

export const HEALTHY: HealthState = { degraded: false, failures: 0, successes: 0, changedAt: 0 };

export function nextHealth(prev: HealthState, ok: boolean, now: number): HealthState {
  const failures = ok ? 0 : prev.failures + 1;
  const successes = ok ? prev.successes + 1 : 0;
  let degraded = prev.degraded;
  if (!degraded && failures >= HEALTH_FAIL_AFTER) degraded = true;
  else if (degraded && successes >= HEALTH_RECOVER_AFTER) degraded = false;
  return { degraded, failures, successes, changedAt: degraded === prev.degraded ? prev.changedAt : now };
}
