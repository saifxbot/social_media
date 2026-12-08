import { createScheduledController } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { describe, expect, it } from "vitest";
import { checkR2Health, deleteExpiredCopies, demoteIdleVideos, pruneViewData, recoverStuckPromotions } from "../src/cron";
import { getDeliveryState } from "../src/db";
import worker from "../src/index";
import { DAY_MS, dayNumber } from "../src/policy";
import { bytes, insertVideo, uid, videoRow } from "./helpers";

describe("demotion", () => {
  it("demotes only old hot videos without recent meaningful views", async () => {
    const now = Date.now();
    const idle = await insertVideo({ id: uid(), tier: "hot", r2_key: "v/x/1.mp4", last_view_at: now - 40 * DAY_MS, tier_changed_at: now - 100 * DAY_MS });
    const watched = await insertVideo({ id: uid(), tier: "hot", r2_key: "v/y/1.mp4", last_view_at: now - 2 * DAY_MS, tier_changed_at: now - 100 * DAY_MS });
    const recent = await insertVideo({ id: uid(), tier: "hot", r2_key: "v/z/1.mp4", published_at: now - 3 * DAY_MS, tier_changed_at: now - 3 * DAY_MS });
    const justPromoted = await insertVideo({ id: uid(), tier: "hot", r2_key: "v/w/1.mp4", last_view_at: null, tier_changed_at: now - DAY_MS });

    await demoteIdleVideos(env, now);

    const demoted = await videoRow(idle.id);
    expect(demoted?.tier).toBe("demoting");
    // The copy outlives every playback URL already handed out (6 h TTL + 1 h).
    expect(demoted?.demote_after).toBe(now + 7 * 3_600_000);
    expect((await videoRow(watched.id))?.tier).toBe("hot");
    expect((await videoRow(recent.id))?.tier).toBe("hot");
    expect((await videoRow(justPromoted.id))?.tier).toBe("hot");
  });

  it("deletes R2 copies once their grace period is over", async () => {
    const now = Date.now();
    const due = uid();
    const waiting = uid();
    await env.MEDIA.put(`v/${due}/4.mp4`, bytes(10));
    await env.MEDIA.put(`v/${waiting}/1.mp4`, bytes(10));
    await insertVideo({ id: due, tier: "demoting", generation: 4, r2_key: `v/${due}/4.mp4`, demote_after: now - 1 });
    await insertVideo({ id: waiting, tier: "demoting", generation: 1, r2_key: `v/${waiting}/1.mp4`, demote_after: now + DAY_MS });

    await deleteExpiredCopies(env, now);

    expect(await videoRow(due)).toMatchObject({ tier: "cold", r2_key: null, demote_after: null, generation: 4 });
    expect(await env.MEDIA.head(`v/${due}/4.mp4`)).toBeNull();
    expect((await videoRow(waiting))?.tier).toBe("demoting");
    expect(await env.MEDIA.head(`v/${waiting}/1.mp4`)).not.toBeNull();
  });
});

describe("stuck promotions", () => {
  it("resets promotions whose workflow never ran", async () => {
    const now = Date.now();
    const stuck = await insertVideo({ id: uid(), tier: "promoting", generation: 2, tier_changed_at: now - 3 * 3_600_000 });
    const fresh = await insertVideo({ id: uid(), tier: "promoting", generation: 1, tier_changed_at: now - 60_000 });

    await recoverStuckPromotions(env, now);

    const row = await videoRow(stuck.id);
    expect(row).toMatchObject({ tier: "cold", promote_failures: 1 });
    expect(row?.last_error).toContain("missing");
    expect((await videoRow(fresh.id))?.tier).toBe("promoting");
  });
});

describe("bookkeeping", () => {
  it("prunes view counts and viewers outside the window, old sessions and old limits", async () => {
    const now = Date.now();
    const id = uid();
    const count = "INSERT INTO view_counts (video_id, day, views) VALUES (?, ?, ?)";
    const session = "INSERT INTO view_sessions (session_id, created_at) VALUES (?, ?)";
    const viewer = "INSERT INTO view_viewers (video_id, viewer, day) VALUES (?, ?, ?)";
    await env.DB.batch([
      env.DB.prepare(count).bind(id, dayNumber(now) - 30, 5),
      env.DB.prepare(count).bind(id, dayNumber(now), 2),
      env.DB.prepare(session).bind(`${id}-old`, now - 3 * DAY_MS),
      env.DB.prepare(session).bind(`${id}-new`, now),
      env.DB.prepare(viewer).bind(id, "old", dayNumber(now) - 30),
      env.DB.prepare(viewer).bind(id, "new", dayNumber(now)),
      env.DB.prepare("INSERT INTO viewer_days (viewer, day, first_at) VALUES (?, ?, ?)").bind(`${id}-old`, dayNumber(now) - 2, now),
      env.DB.prepare("INSERT INTO viewer_days (viewer, day, first_at) VALUES (?, ?, ?)").bind(`${id}-new`, dayNumber(now), now),
      env.DB.prepare("INSERT OR REPLACE INTO promotion_days (day, bytes) VALUES (?, 1)").bind(dayNumber(now) - 40),
    ]);

    await pruneViewData(env, now);

    const { results: counts } = await env.DB.prepare("SELECT views FROM view_counts WHERE video_id = ?").bind(id).all();
    expect(counts).toEqual([{ views: 2 }]);
    const { results: sessions } = await env.DB.prepare("SELECT session_id FROM view_sessions WHERE session_id LIKE ?")
      .bind(`${id}-%`)
      .all();
    expect(sessions).toEqual([{ session_id: `${id}-new` }]);
    const { results: viewers } = await env.DB.prepare("SELECT viewer FROM view_viewers WHERE video_id = ?").bind(id).all();
    expect(viewers).toEqual([{ viewer: "new" }]);
    const { results: days } = await env.DB.prepare("SELECT viewer FROM viewer_days WHERE viewer LIKE ?").bind(`${id}-%`).all();
    expect(days).toEqual([{ viewer: `${id}-new` }]);
    const budget = await env.DB.prepare("SELECT day FROM promotion_days WHERE day = ?").bind(dayNumber(now) - 40).first();
    expect(budget).toBeNull();
  });
});

describe("R2 health probe", () => {
  it("records a healthy probe and creates the canary object", async () => {
    const state = await checkR2Health(env, Date.now());
    expect(state).toMatchObject({ degraded: false, failures: 0 });
    expect(await env.MEDIA.head("_health/canary")).not.toBeNull();
    expect((await getDeliveryState(env.DB)).health.successes).toBeGreaterThan(0);
  });

  it("runs from the cron trigger", async () => {
    const before = (await getDeliveryState(env.DB)).health.successes;
    await worker.scheduled(createScheduledController({ cron: "* * * * *" }), env);
    expect((await getDeliveryState(env.DB)).health.successes).toBe(before + 1);
    // The maintenance trigger runs every job without throwing.
    await worker.scheduled(createScheduledController({ cron: "*/15 * * * *" }), env);
  });
});
