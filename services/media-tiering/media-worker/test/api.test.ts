import { createExecutionContext } from "cloudflare:test";
import { env } from "cloudflare:workers";
import { afterEach, describe, expect, it, vi } from "vitest";
import { cancelDemotion, putSetting } from "../src/db";
import { DAY_MS, HEALTHY } from "../src/policy";
import handler from "../src/index";
import { createViewToken, randomId, verifySignedUrl } from "../src/signing";
import {
  ageViewData,
  api,
  apiWithPolicy,
  BUNNY,
  bytes,
  fakeHostbrr,
  HOSTBRR,
  insertVideo,
  LIBRARY,
  MEDIA,
  putJson,
  uid,
  videoRow,
  worker,
} from "./helpers";

const OLD = "2020-01-01T00:00:00Z";

afterEach(async () => {
  vi.restoreAllMocks();
  await putSetting(env.DB, "delivery_mode", "auto", Date.now());
  await putSetting(env.DB, "r2_health", JSON.stringify(HEALTHY), Date.now());
});

async function playback(id: string) {
  const res = await api(`/api/playback/${id}`);
  expect(res.status).toBe(200);
  return res.json<{ source: string; url: string; viewToken: string; meaningfulAfterSeconds: number; expiresAt: string }>();
}

/**
 * A view token as if playback started `secondsAgo` seconds ago, for a new viewer unless `u` says
 * which (null: a playback requested without a viewer id).
 */
async function tokenStartedAgo(
  videoId: string,
  secondsAgo: number,
  duration: number | null = null,
  extra: { u?: string | null; src?: "r2" | "hostbrr" | "bunny" } = {},
) {
  const iat = Math.floor(Date.now() / 1000) - secondsAgo;
  const { u = uid("viewer"), ...rest } = extra;
  return createViewToken(env.MEDIA_SIGNING_KEY, {
    v: videoId,
    s: randomId(),
    iat,
    exp: iat + 21600,
    d: duration,
    ...(u === null ? {} : { u }),
    ...rest,
  });
}

async function stats(id: string) {
  return (await api(`/api/videos/${id}`)).json<{ tier: string; viewersInWindow: number; meaningfulViewsInWindow: number; hostbrrBytesInWindow: number }>();
}

/** What the app server sends for a viewer's playback (see src/lib/media in the app). */
function report(path: string, viewer: string, watchedSeconds: number) {
  return api("/api/views/report", { method: "POST", body: JSON.stringify({ path, viewer, watchedSeconds }) });
}

/** A video addressed by its path on the box, as the app registers it. */
async function appVideo(fields: { duration_sec: number; size_bytes?: number; published_at?: number }) {
  const id = uid();
  return insertVideo({ id, path: `media/${id}_720p.mp4`, ...fields });
}

function beacon(token: string, watchedSeconds: number) {
  // Exactly what navigator.sendBeacon sends: a text/plain body, no API key.
  return worker("/api/views", {
    method: "POST",
    body: JSON.stringify({ token, watchedSeconds }),
    headers: { "content-type": "text/plain;charset=UTF-8" },
  });
}

describe("auth", () => {
  it("serves nothing while a secret is missing or too short to be random", async () => {
    const ctx = createExecutionContext();
    const weak = { ...env, MEDIA_SIGNING_KEY: "short" } as Env;
    const res = await handler.fetch(new Request(`${MEDIA}/healthz`) as Request<unknown, IncomingRequestCfProperties>, weak, ctx);
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: "media service is not configured" });
  });

  it("requires the API key for everything except view beacons", async () => {
    expect((await worker("/api/playback/x")).status).toBe(401);
    expect((await worker("/api/playback/x", { headers: { authorization: "Bearer nope" } })).status).toBe(401);
    expect((await worker("/api/delivery")).status).toBe(401);
  });
});

describe("registering videos", () => {
  it("validates input", async () => {
    const id = uid();
    const base = { box: "box1", path: "2026/10/a.mp4", sizeBytes: 10 };
    expect((await putJson(`/api/videos/${id}`, { ...base, path: "../etc/passwd.mp4" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, path: "/abs.mp4" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, path: "a/.hidden.mp4" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, path: "a/b.exe" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, box: "nope" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, sizeBytes: -1 })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, publishedAt: "yesterday" })).status).toBe(400);
    // A date ahead would keep the video "recent" (never demoted) until then.
    expect((await putJson(`/api/videos/${id}`, { ...base, publishedAt: "2099-01-01T00:00:00Z" })).status).toBe(400);
    // The served type comes from the extension; a caller can't make R2 serve a page.
    expect((await putJson(`/api/videos/${id}`, { ...base, contentType: "text/html" })).status).toBe(400);
    expect((await putJson(`/api/videos/${id}`, { ...base, contentType: "video/mp4", publishedAt: OLD })).status).toBe(201);
    expect((await putJson("/api/videos/bad%20id", base)).status).toBe(400);
  });

  it("keeps old videos cold and streams them from HostBrr", async () => {
    const id = uid();
    const res = await putJson(`/api/videos/${id}`, {
      box: "box1",
      path: `2020/01/${id}.mp4`,
      sizeBytes: 5000,
      durationSec: 600,
      publishedAt: OLD,
    });
    expect(res.status).toBe(201);
    expect(await res.json()).toMatchObject({ id, tier: "cold", contentType: "video/mp4" });

    const play = await playback(id);
    expect(play.source).toBe("hostbrr");
    expect(play.meaningfulAfterSeconds).toBe(30);
    // Cold playbacks with a known duration report progress for the bandwidth rule.
    expect(play).toMatchObject({ progressIntervalSeconds: 60 });
    const url = new URL(play.url);
    expect(url.origin).toBe(HOSTBRR);
    expect(url.pathname).toBe(`/v/2020/01/${id}.mp4`);
    expect(await verifySignedUrl(url, env.HOSTBRR_SIGNING_KEY, Math.floor(Date.now() / 1000))).toBe("ok");
    expect(Date.parse(play.expiresAt) - Date.now()).toBeGreaterThan(5 * 3600 * 1000);
  });
});

describe("view beacons", () => {
  it("count one meaningful view per playback session", async () => {
    const { id } = await insertVideo({ id: uid() });
    const token = await tokenStartedAgo(id, 60);

    expect(await (await beacon(token, 10)).json()).toEqual({ counted: false });
    expect(await (await beacon(token, 31)).json()).toEqual({ counted: true });
    expect(await (await beacon(token, 45)).json()).toEqual({ counted: false, reason: "already counted" });
    expect((await (await api(`/api/videos/${id}`)).json<{ meaningfulViewsInWindow: number }>()).meaningfulViewsInWindow).toBe(1);
  });

  it("use 20% of the duration for short videos", async () => {
    const { id } = await insertVideo({ id: uid(), duration_sec: 40 });
    const play = await playback(id);
    expect(play.meaningfulAfterSeconds).toBe(8);
    expect(await (await beacon(await tokenStartedAgo(id, 20, 40), 8.2)).json()).toEqual({ counted: true });
  });

  it("reject forged tokens and impossible watch times", async () => {
    const { id } = await insertVideo({ id: uid() });
    const forged = await createViewToken("not-the-key", { v: id, s: "s", iat: 0, exp: 9e9, d: null });
    expect((await beacon(forged, 40)).status).toBe(403);
    // Token issued 10 s ago cannot carry 40 s of watching.
    expect((await beacon(await tokenStartedAgo(id, 10), 40)).status).toBe(422);
    expect((await worker("/api/views", { method: "POST", body: "not json" })).status).toBe(400);
  });
});

describe("promotion rules", () => {
  it("count distinct viewers: one person replaying a video does not promote it", async () => {
    const { id, path } = await insertVideo({ id: uid(), duration_sec: 20 });
    fakeHostbrr({ [path]: bytes(1000) });
    const watch = async (viewer: string) => {
      const play = await (await api(`/api/playback/${id}?viewer=${viewer}`)).json<{ viewToken: string }>();
      return (await beacon(play.viewToken, 4.5)).json();
    };

    for (let i = 0; i < 3; i++) expect(await watch("alice")).toEqual({ counted: true });
    expect(await stats(id)).toMatchObject({ tier: "cold", viewersInWindow: 1, meaningfulViewsInWindow: 3 });

    await watch("bob");
    expect((await stats(id)).tier).toBe("cold");
    await watch("carol");
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
    expect((await stats(id)).viewersInWindow).toBe(3);
  });

  it("promote on HostBrr bandwidth: one viewer streaming the whole file", async () => {
    const { id, path } = await insertVideo({ id: uid(), duration_sec: 100, size_bytes: 1000 });
    fakeHostbrr({ [path]: bytes(1000) });
    const token = await tokenStartedAgo(id, 200, 100, { src: "hostbrr" });

    expect(await (await beacon(token, 30)).json()).toEqual({ counted: true });
    expect(await (await beacon(token, 60)).json()).toEqual({ counted: false, reason: "already counted" });
    expect(await stats(id)).toMatchObject({ tier: "cold", viewersInWindow: 1, hostbrrBytesInWindow: 600 });
    // A late, smaller report adds nothing.
    await beacon(token, 50);
    expect((await stats(id)).hostbrrBytesInWindow).toBe(600);

    await beacon(token, 100); // 100% of a 1000-byte file streamed from HostBrr
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("count a video left looping as watched once", async () => {
    const { id } = await insertVideo({ id: uid(), duration_sec: 100, size_bytes: 1000 });
    await beacon(await tokenStartedAgo(id, 20_000, 100, { src: "hostbrr" }), 20_000);
    expect((await stats(id)).hostbrrBytesInWindow).toBe(1250); // capped at 125 s (100 s x 1.2 + 5)
  });

  it("only count bandwidth for playbacks that stream from HostBrr", async () => {
    const { id } = await insertVideo({ id: uid(), duration_sec: 100, size_bytes: 1000 });
    for (const src of ["bunny", "r2"] as const) await beacon(await tokenStartedAgo(id, 200, 100, { src }), 100);
    expect(await stats(id)).toMatchObject({ tier: "cold", hostbrrBytesInWindow: 0, viewersInWindow: 2 });
  });

  it("ask hot playbacks for no progress reports", async () => {
    const { id } = await insertVideo({ id: uid(), tier: "hot", generation: 1, r2_key: "v/x/1.mp4", duration_sec: 100 });
    const play = await (await api(`/api/playback/${id}`)).json<{ source: string; progressIntervalSeconds: number | null }>();
    expect(play).toMatchObject({ source: "r2", progressIntervalSeconds: null });
  });

  it("count playbacks requested without a viewer id as one viewer", async () => {
    const { id } = await insertVideo({ id: uid(), duration_sec: 20 });
    for (let i = 0; i < 3; i++) await beacon(await tokenStartedAgo(id, 60, 20, { u: null }), 10);
    expect(await stats(id)).toMatchObject({ tier: "cold", viewersInWindow: 1 });
  });

  it("reject an over-long viewer id", async () => {
    const { id } = await insertVideo({ id: uid() });
    expect((await api(`/api/playback/${id}?viewer=${"x".repeat(201)}`)).status).toBe(400);
  });
});

describe("media router (/media/<path>)", () => {
  it("redirects to wherever the file is served from right now", async () => {
    const id = uid();
    const path = `media/${id}_720p.mp4`;
    await insertVideo({ id, path, duration_sec: 60 });

    const cold = await worker(`/${path}`, { redirect: "manual" });
    expect(cold.status).toBe(302);
    expect(cold.headers.get("cache-control")).toBe("private, max-age=300");
    const coldUrl = new URL(cold.headers.get("location")!);
    expect(coldUrl.origin).toBe(HOSTBRR);
    expect(coldUrl.pathname).toBe(`/v/${path}`);
    expect(await verifySignedUrl(coldUrl, env.HOSTBRR_SIGNING_KEY, Math.floor(Date.now() / 1000))).toBe("ok");

    await env.DB.prepare(
      "UPDATE videos SET tier = 'hot', generation = 1, r2_key = ?, r2_source = box || '|' || size_bytes || '|' || path WHERE id = ?",
    )
      .bind(`v/${id}/1.mp4`, id)
      .run();
    const hot = await worker(`/${path}`, { method: "HEAD", redirect: "manual" });
    expect(new URL(hot.headers.get("location")!).pathname).toBe(`/v/${id}/1.mp4`);

    await api("/api/delivery", { method: "PUT", body: JSON.stringify({ mode: "bunny" }) });
    const failover = await worker(`/${path}`, { redirect: "manual" });
    expect(new URL(failover.headers.get("location")!).origin).toBe(BUNNY);
  });

  it("404s for unknown or malformed paths", async () => {
    expect((await worker("/media/nope_720p.mp4", { redirect: "manual" })).status).toBe(404);
    expect((await worker("/media/../x.mp4", { redirect: "manual" })).status).toBe(404);
  });
});

describe("app-reported views (/api/views/report)", () => {
  it("count each viewer once per day and promote on the third", async () => {
    const { id, path } = await appVideo({ duration_sec: 120, size_bytes: 1000 });
    fakeHostbrr({ [path]: bytes(1000) });
    const [user1, user2, anon] = [uid("user"), uid("user"), uid("ip")];

    expect(await (await report(path, user1, 2)).json()).toEqual({ counted: false }); // playback starts
    await ageViewData(40);
    expect(await (await report(path, user1, 31)).json()).toEqual({ counted: true });
    expect(await (await report(path, user1, 45)).json()).toEqual({ counted: false, reason: "already counted" });
    expect(await stats(id)).toMatchObject({ tier: "cold", viewersInWindow: 1 });
    // 45 s of a 120 s, 1000-byte file (each report's share is rounded to whole bytes).
    expect((await stats(id)).hostbrrBytesInWindow).toBeCloseTo(375, -1);

    for (const viewer of [user2, anon]) await report(path, viewer, 2);
    await ageViewData(40);
    await report(path, user2, 40);
    expect((await stats(id)).tier).toBe("cold");
    await report(path, anon, 30);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("caps positions at the video's length", async () => {
    const { id, path } = await appVideo({ duration_sec: 100, size_bytes: 1000 });
    const viewer = uid("user");
    await report(path, viewer, 0);
    await ageViewData(200);
    await report(path, viewer, 99_999);
    expect((await stats(id)).hostbrrBytesInWindow).toBe(1250); // 125 s (100 s x 1.2 + 5) of a 10 B/s file
  });

  it("credit no more watching than the playback has existed", async () => {
    const { id, path } = await appVideo({ duration_sec: 600, size_bytes: 6000 });
    const viewer = uid("user");
    // A client claiming a whole watch in its first report gets a few seconds, not 600.
    expect(await (await report(path, viewer, 600)).json()).toEqual({ counted: false });
    expect((await stats(id)).hostbrrBytesInWindow).toBe(50); // 5 s of a 10 B/s file
    // 40 s later the same claim is credited up to 45 s: now a meaningful view (30 s).
    await ageViewData(40);
    expect(await (await report(path, viewer, 600)).json()).toEqual({ counted: true });
    expect(await stats(id)).toMatchObject({ tier: "cold", viewersInWindow: 1 });
    expect((await stats(id)).hostbrrBytesInWindow).toBeCloseTo(450, -1); // 45 s, plus the ms the test takes
  });

  it("share one viewer's real time between videos played at once", async () => {
    const videos = await Promise.all([1, 2, 3, 4, 5].map(() => appVideo({ duration_sec: 600, size_bytes: 6000 })));
    const viewer = uid("user");
    for (const v of videos) await report(v.path, viewer, 0); // five playbacks start together
    await ageViewData(60);
    // Reported at the same moment: the allowance is checked and spent in one statement each.
    await Promise.all(videos.map((v) => report(v.path, viewer, 600)));
    // 60 s of real time is at most 150 s of watching (2 x 60 + 30) in all, not 5 x 65.
    let credited = 0;
    for (const v of videos) credited += (await stats(v.id)).hostbrrBytesInWindow / 10;
    expect(credited).toBeCloseTo(150, 0);
  });

  it("never make a view meaningful on slack alone", async () => {
    const { id, path } = await appVideo({ duration_sec: 20 }); // meaningful after 4 s
    const viewer = uid("user");
    await report(path, viewer, 0);
    // Claiming 4 s at once: credited (within the slack), but real time doesn't cover it yet.
    expect(await (await report(path, viewer, 4)).json()).toEqual({ counted: false });
    await ageViewData(3);
    expect(await (await report(path, viewer, 4)).json()).toEqual({ counted: true });
    expect((await stats(id)).viewersInWindow).toBe(1);
  });

  it("ignore a viewer's meaningful views beyond the daily limit", async () => {
    const videos = await Promise.all([1, 2, 3].map(() => appVideo({ duration_sec: 20 })));
    const viewer = uid("user");
    const limited = (path: string, watchedSeconds: number) =>
      apiWithPolicy({ viewerDailyViews: 2 }, "/api/views/report", {
        method: "POST",
        body: JSON.stringify({ path, viewer, watchedSeconds }),
      });
    for (const v of videos) await limited(v.path, 0);
    await ageViewData(10);
    const answers = [];
    for (const v of videos) answers.push(await (await limited(v.path, 5)).json());
    expect(answers).toEqual([{ counted: true }, { counted: true }, { counted: false, reason: "viewer limit" }]);
    expect((await stats(videos[2]!.id)).viewersInWindow).toBe(0);
  });

  it("need the API key and a known path", async () => {
    const res = await worker("/api/views/report", { method: "POST", body: JSON.stringify({ path: "media/x.mp4", viewer: "u", watchedSeconds: 1 }) });
    expect(res.status).toBe(401);
    expect((await report("media/unknown.mp4", "u", 1)).status).toBe(404);
    expect((await report("../x.mp4", "u", 1)).status).toBe(400);
  });
});

describe("promotion lifecycle", () => {
  it("copies a video to R2 after 3 meaningful views and then serves it from R2", async () => {
    const id = uid();
    const path = `2019/05/${id}.mp4`;
    const file = bytes(300_000);
    const hostbrr = fakeHostbrr({ [path]: file });
    await putJson(`/api/videos/${id}`, { box: "box1", path, sizeBytes: file.length, publishedAt: OLD });

    for (let i = 0; i < 2; i++) await beacon(await tokenStartedAgo(id, 120), 60);
    expect((await videoRow(id))?.tier).toBe("cold");

    await beacon(await tokenStartedAgo(id, 120), 60);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });

    const row = (await videoRow(id))!;
    expect(row.r2_key).toBe(`v/${id}/1.mp4`);
    expect(new Uint8Array(await (await env.MEDIA.get(row.r2_key!))!.arrayBuffer())).toEqual(file);
    expect(hostbrr.requests.every((r) => r.range === `bytes=0-${file.length - 1}`)).toBe(true);

    const play = await playback(id);
    expect(play.source).toBe("r2");
    const url = new URL(play.url);
    expect(url.origin).toBe(MEDIA);
    const res = await worker(url.pathname + url.search, { headers: { range: "bytes=0-99" } });
    expect(res.status).toBe(206);
    expect(new Uint8Array(await res.arrayBuffer())).toEqual(file.slice(0, 100));
  });

  it("copies a recent upload to R2 at its first meaningful view (recentPromotion: view)", async () => {
    const id = uid();
    const path = `media/${id}_720p.mp4`;
    const file = bytes(50_000, 3);
    fakeHostbrr({ [path]: file });
    // The committed policy copies at registration ("upload"), so this test runs with "view".
    const res = await apiWithPolicy({ recentPromotion: "view" }, `/api/videos/${id}`, {
      method: "PUT",
      body: JSON.stringify({ box: "box1", path, sizeBytes: file.length, durationSec: 20 }),
    });
    expect(res.status).toBe(201);
    // Nothing is copied for an upload nobody watches, and starting playback isn't watching.
    expect((await apiWithPolicy({ recentPromotion: "view" }, `/${path}`, { redirect: "manual" })).status).toBe(302);
    expect((await videoRow(id))?.tier).toBe("cold");

    const viewer = uid("user");
    const send = (watchedSeconds: number) =>
      apiWithPolicy({ recentPromotion: "view" }, "/api/views/report", {
        method: "POST",
        body: JSON.stringify({ path, viewer, watchedSeconds }),
      });
    await send(0);
    await ageViewData(10);
    expect(await (await send(5)).json()).toEqual({ counted: true });
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("copies recent uploads to R2 on registration with recentPromotion: upload", async () => {
    const id = uid();
    const path = `2026/10/${id}.mp4`;
    const file = bytes(50_000, 3);
    fakeHostbrr({ [path]: file });
    const res = await apiWithPolicy({ recentPromotion: "upload" }, `/api/videos/${id}`, {
      method: "PUT",
      body: JSON.stringify({ box: "box1", path, sizeBytes: file.length }),
    });
    expect(res.status).toBe(201);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("copies a recent upload to R2 without any view (committed policy: upload)", async () => {
    expect(env.POLICY.recentPromotion).toBe("upload");
    const id = uid();
    const path = `media/${id}_720p.mp4`;
    const file = bytes(50_000, 3);
    fakeHostbrr({ [path]: file });
    // No publishedAt: published now, so the video is recent.
    const res = await putJson(`/api/videos/${id}`, { box: "box1", path, sizeBytes: file.length, durationSec: 20 });
    expect(res.status).toBe(201);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("an old video still needs 3 viewers under the committed policy", async () => {
    const id = uid();
    const path = `2019/05/${id}.mp4`;
    const file = bytes(50_000, 3);
    fakeHostbrr({ [path]: file });
    const res = await putJson(`/api/videos/${id}`, { box: "box1", path, sizeBytes: file.length, durationSec: 20, publishedAt: OLD });
    expect(res.status).toBe(201);
    expect((await videoRow(id))?.tier).toBe("cold"); // registering an old video copies nothing

    const watch = async (viewer: string) => {
      await report(path, viewer, 0);
      await ageViewData(10);
      expect(await (await report(path, viewer, 5)).json()).toEqual({ counted: true });
    };
    await watch(uid("user"));
    await watch(uid("user"));
    expect((await videoRow(id))?.tier).toBe("cold"); // two viewers of three
    await watch(uid("user"));
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("stops automatic copies at the daily budget, but not manual ones", async () => {
    const day = Math.floor(Date.now() / DAY_MS);
    const used = (await env.DB.prepare("SELECT bytes FROM promotion_days WHERE day = ?").bind(day).first<{ bytes: number }>())?.bytes ?? 0;
    const policy = { dailyPromotionGB: (used + 3000) / 1e9 }; // room for one 2000-byte video today
    const videos = await Promise.all([1, 2].map(() => appVideo({ duration_sec: 20, size_bytes: 2000 })));
    fakeHostbrr(Object.fromEntries(videos.map((v) => [v.path, bytes(2000)])));
    const viewers = [uid("user"), uid("user"), uid("user")];
    const send = (path: string, viewer: string, watchedSeconds: number) =>
      apiWithPolicy(policy, "/api/views/report", { method: "POST", body: JSON.stringify({ path, viewer, watchedSeconds }) });

    for (const v of videos) for (const viewer of viewers) await send(v.path, viewer, 0);
    await ageViewData(10);
    for (const v of videos) for (const viewer of viewers) await send(v.path, viewer, 5);
    await vi.waitFor(async () => expect((await videoRow(videos[0]!.id))?.tier).toBe("hot"), { timeout: 10_000 });
    expect(await stats(videos[1]!.id)).toMatchObject({ tier: "cold", viewersInWindow: 3 });

    await apiWithPolicy(policy, `/api/videos/${videos[1]!.id}/promote`, { method: "POST" });
    await vi.waitFor(async () => expect((await videoRow(videos[1]!.id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("never goes over the daily budget when many videos qualify at the same moment", async () => {
    const day = Math.floor(Date.now() / DAY_MS);
    const used = (await env.DB.prepare("SELECT bytes FROM promotion_days WHERE day = ?").bind(day).first<{ bytes: number }>())?.bytes ?? 0;
    const policy = { dailyPromotionGB: (used + 2500) / 1e9 }; // room for one 2000-byte video
    const videos = await Promise.all([1, 2, 3, 4, 5].map(() => appVideo({ duration_sec: 20, size_bytes: 2000 })));
    fakeHostbrr(Object.fromEntries(videos.map((v) => [v.path, bytes(2000)])));
    const viewers = [uid("user"), uid("user"), uid("user")];
    const send = (path: string, viewer: string, watchedSeconds: number) =>
      apiWithPolicy(policy, "/api/views/report", { method: "POST", body: JSON.stringify({ path, viewer, watchedSeconds }) });

    for (const v of videos) for (const viewer of viewers) await send(v.path, viewer, 0);
    await ageViewData(10);
    for (const v of videos) for (const viewer of viewers.slice(0, 2)) await send(v.path, viewer, 5);
    // The third viewer of all five videos at once: each video qualifies, only one fits.
    await Promise.all(videos.map((v) => send(v.path, viewers[2]!, 5)));
    await vi.waitFor(
      async () => {
        const tiers = await Promise.all(videos.map(async (v) => (await videoRow(v.id))?.tier));
        expect(tiers.filter((t) => t !== "cold")).toHaveLength(1);
      },
      { timeout: 10_000 },
    );
    const after = (await env.DB.prepare("SELECT bytes FROM promotion_days WHERE day = ?").bind(day).first<{ bytes: number }>())?.bytes;
    expect(after).toBe(used + 2000);
  });

  it("brings a demoting video back to R2 when it gets popular again", async () => {
    const id = uid();
    await env.MEDIA.put(`v/${id}/2.mp4`, bytes(10));
    await insertVideo({ id, tier: "demoting", generation: 2, r2_key: `v/${id}/2.mp4`, demote_after: Date.now() + DAY_MS });
    expect((await playback(id)).source).toBe("hostbrr");
    for (let i = 0; i < 3; i++) await beacon(await tokenStartedAgo(id, 120), 60);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"));
    expect((await playback(id)).source).toBe("r2");
  });

  it("supports manual demote and delete", async () => {
    const id = uid();
    const key = `v/${id}/1.mp4`;
    await env.MEDIA.put(key, bytes(10));
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: key });

    const demoted = await api(`/api/videos/${id}/demote`, { method: "POST" });
    expect(await demoted.json()).toMatchObject({ tier: "demoting" });
    expect((await playback(id)).source).toBe("hostbrr");

    const row = (await videoRow(id))!;
    expect((await api(`/api/videos/${id}`, { method: "DELETE" })).status).toBe(400); // which file?
    expect((await api(`/api/videos/${id}?path=media/other.mp4`, { method: "DELETE" })).status).toBe(409);
    expect((await api(`/api/videos/${id}?path=${encodeURIComponent(row.path)}`, { method: "DELETE" })).status).toBe(204);
    expect(await env.MEDIA.head(key)).toBeNull();
    expect((await api(`/api/videos/${id}`)).status).toBe(404);
    expect((await api(`/api/videos/${id}?path=${encodeURIComponent(row.path)}`, { method: "DELETE" })).status).toBe(404);
  });

  it("never deletes a video registered for another file with the same id", async () => {
    // The app derives ids from file names, so media/a_720p.mp4 and media/a_720p.webm share one.
    const id = uid();
    await insertVideo({ id, path: `media/${id}.mp4`, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4` });
    const res = await api(`/api/videos/${id}?path=${encodeURIComponent(`media/${id}.webm`)}`, { method: "DELETE" });
    expect(res.status).toBe(409);
    expect((await videoRow(id))?.tier).toBe("hot");
  });

  it("never serves an R2 copy of a file that was replaced", async () => {
    const id = uid();
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4`, r2_source: "box1|1|archive/old.mp4" });
    expect((await playback(id)).source).toBe("hostbrr");
  });

  it("keeps the automatic rules within maxHotGB of R2 storage", async () => {
    const inR2 = await env.DB.prepare(
      "SELECT COALESCE(SUM(size_bytes), 0) AS bytes FROM videos WHERE tier IN ('promoting', 'hot', 'demoting')",
    ).first<{ bytes: number }>();
    const policy = { maxHotGB: ((inR2?.bytes ?? 0) + 3000) / 1e9 }; // room for one more 2000-byte video
    const videos = await Promise.all([1, 2].map(() => appVideo({ duration_sec: 20, size_bytes: 2000 })));
    fakeHostbrr(Object.fromEntries(videos.map((v) => [v.path, bytes(2000)])));
    const viewers = [uid("user"), uid("user"), uid("user")];
    const send = (path: string, viewer: string, watchedSeconds: number) =>
      apiWithPolicy(policy, "/api/views/report", { method: "POST", body: JSON.stringify({ path, viewer, watchedSeconds }) });
    for (const v of videos) for (const viewer of viewers) await send(v.path, viewer, 0);
    await ageViewData(10);
    await Promise.all(videos.map(async (v) => {
      for (const viewer of viewers) await send(v.path, viewer, 5);
    }));
    await vi.waitFor(
      async () => {
        const tiers = await Promise.all(videos.map(async (v) => (await videoRow(v.id))?.tier));
        expect(tiers.filter((t) => t !== "cold")).toHaveLength(1);
      },
      { timeout: 10_000 },
    );
  });

  it("promotes videos whose ids are too long for a Workflow instance id", async () => {
    const id = `${uid()}-${"x".repeat(100)}`.slice(0, 128);
    const path = `2026/10/${id}.mp4`;
    fakeHostbrr({ [path]: bytes(5000) });
    await insertVideo({ id, path, size_bytes: 5000 });
    await api(`/api/videos/${id}/promote`, { method: "POST" });
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
  });

  it("demotes a hot video whose file was replaced", async () => {
    const id = uid();
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4`, path: `x/${id}.mp4`, size_bytes: 1000 });
    const res = await putJson(`/api/videos/${id}`, { box: "box1", path: `x/${id}.mp4`, sizeBytes: 2000, publishedAt: OLD });
    expect(await res.json()).toMatchObject({ tier: "demoting", sizeBytes: 2000 });
  });

  it("never brings back an R2 copy of a replaced file", async () => {
    const id = uid();
    const key = `v/${id}/1.mp4`;
    await env.MEDIA.put(key, bytes(1000));
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: key, path: `x/${id}.mp4`, size_bytes: 1000 });

    // Same size, different file: still a replacement.
    const res = await putJson(`/api/videos/${id}`, { box: "box1", path: `y/${id}.mp4`, sizeBytes: 1000, publishedAt: OLD });
    expect(await res.json()).toMatchObject({ tier: "demoting" });
    expect((await playback(id)).source).toBe("hostbrr");

    // Popularity and a manual promote both try to revive the copy; neither may.
    for (let i = 0; i < 3; i++) await beacon(await tokenStartedAgo(id, 120), 60);
    expect(await cancelDemotion(env.DB, id, Date.now())).toBe(false);
    await api(`/api/videos/${id}/promote`, { method: "POST" });
    expect((await videoRow(id))?.tier).toBe("demoting");
    expect((await playback(id)).source).toBe("hostbrr");
  });

  it("keeps a hot video hot when it is re-registered with the same file", async () => {
    const id = uid();
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4`, path: `x/${id}.mp4`, size_bytes: 1000 });
    const res = await putJson(`/api/videos/${id}`, {
      box: "box1",
      path: `x/${id}.mp4`,
      sizeBytes: 1000,
      durationSec: 90,
      publishedAt: OLD,
    });
    expect(await res.json()).toMatchObject({ tier: "hot", durationSec: 90 });
  });

  it("records which file a promoted copy came from", async () => {
    const id = uid();
    const path = `2019/06/${id}.mp4`;
    const file = bytes(20_000, 5);
    fakeHostbrr({ [path]: file });
    await putJson(`/api/videos/${id}`, { box: "box1", path, sizeBytes: file.length, publishedAt: OLD });
    await api(`/api/videos/${id}/promote`, { method: "POST" });
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });
    expect((await videoRow(id))?.r2_source).toBe(`box1|${file.length}|${path}`);
  });
});

describe("failover", () => {
  it("routes playback according to the delivery mode and R2 health", async () => {
    const id = uid();
    await insertVideo({ id, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4` });
    const cold = uid();
    await insertVideo({ id: cold });

    expect((await playback(id)).source).toBe("r2");

    await putSetting(env.DB, "r2_health", JSON.stringify({ ...HEALTHY, degraded: true }), Date.now());
    const degraded = await playback(id);
    expect(degraded.source).toBe("bunny");
    expect(new URL(degraded.url).origin).toBe(BUNNY);
    expect((await playback(cold)).source).toBe("hostbrr");

    const set = await api("/api/delivery", { method: "PUT", body: JSON.stringify({ mode: "bunny" }) });
    expect(await set.json()).toMatchObject({ mode: "bunny" });
    expect((await playback(cold)).source).toBe("bunny");

    await api("/api/delivery", { method: "PUT", body: JSON.stringify({ mode: "hostbrr" }) });
    expect((await playback(id)).source).toBe("hostbrr");

    expect((await api("/api/delivery", { method: "PUT", body: JSON.stringify({ mode: "x" }) })).status).toBe(400);
    expect(await (await worker("/healthz")).json()).toMatchObject({ ok: true, mode: "hostbrr", r2Degraded: true });
  });
});

describe("library videos (registered on first watch)", () => {
  /** `<creator>/videos/<video>/source.mp4`, as the YouTube import stored it on the public site. */
  function libraryPath(): string {
    return `${crypto.randomUUID()}/videos/${crypto.randomUUID()}/source.mp4`;
  }
  const registerIfAbsent = (id: string, body: unknown) => putJson(`/api/videos/${id}?ifAbsent=1`, body);
  const countRows = async (id: string) =>
    (await env.DB.prepare("SELECT count(*) AS n FROM videos WHERE id = ?").bind(id).first<{ n: number }>())!.n;

  it("streams an unregistered library file from the public site, writing nothing", async () => {
    const path = libraryPath();
    const res = await worker(`/${path}`, { redirect: "manual" });
    expect(res.status).toBe(302);
    expect(res.headers.get("location")).toBe(`${LIBRARY}/${path}`);
    expect(res.headers.get("cache-control")).toBe("private, max-age=300");
    const rows = await env.DB.prepare("SELECT count(*) AS n FROM videos WHERE path = ?").bind(path).first<{ n: number }>();
    expect(rows!.n).toBe(0);
  });

  it("serves only real library paths that way", async () => {
    for (const path of ["abc/videos/def/source.mp4", `${crypto.randomUUID()}/videos/${crypto.randomUUID()}/x.php`, "posts/a.mp4"]) {
      expect((await worker(`/${path}`, { redirect: "manual" })).status).toBe(404);
    }
  });

  it("registers a video once, however many times and however concurrently it is asked", async () => {
    const id = uid("yt-");
    const path = libraryPath();
    const body = { box: "library", path, sizeBytes: 5000, durationSec: 100, publishedAt: OLD };

    const answers = await Promise.all(Array.from({ length: 5 }, () => registerIfAbsent(id, body)));
    expect(answers.map((r) => r.status).sort()).toEqual([200, 200, 200, 200, 201]);
    expect(await countRows(id)).toBe(1);

    const before = (await videoRow(id))!;
    const again = await registerIfAbsent(id, { ...body, sizeBytes: 9999 });
    expect(again.status).toBe(200);
    const after = (await videoRow(id))!;
    expect(after.size_bytes).toBe(5000); // never updated by a later registration
    expect(after.updated_at).toBe(before.updated_at);
  });

  it("never resets a video already hot", async () => {
    const id = uid("yt-");
    const path = libraryPath();
    await insertVideo({ id, box: "library", path, tier: "hot", generation: 1, r2_key: `v/${id}/1.mp4` });
    const res = await registerIfAbsent(id, { box: "library", path, sizeBytes: 1000, publishedAt: OLD });
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ tier: "hot", r2Key: `v/${id}/1.mp4` });
  });

  it("copies a registered library video from the public site to R2 on the third viewer, then serves it from R2", async () => {
    const id = uid("yt-");
    const path = libraryPath();
    const file = bytes(200_000, 7);
    const site = fakeHostbrr({ [path]: file });

    expect((await registerIfAbsent(id, { box: "library", path, sizeBytes: file.length, durationSec: 120, publishedAt: OLD })).status).toBe(201);
    const cold = await worker(`/${path}`, { redirect: "manual" });
    expect(cold.headers.get("location")).toBe(`${LIBRARY}/${path}`); // registered but cold: still the public site

    const viewers = [uid("user"), uid("user"), uid("user")];
    for (const viewer of viewers) await report(path, viewer, 2);
    await ageViewData(40);
    for (const viewer of viewers.slice(0, 2)) await report(path, viewer, 35);
    expect((await stats(id)).tier).toBe("cold");
    await report(path, viewers[2]!, 35);
    await vi.waitFor(async () => expect((await videoRow(id))?.tier).toBe("hot"), { timeout: 10_000 });

    const row = (await videoRow(id))!;
    expect(new Uint8Array(await (await env.MEDIA.get(row.r2_key!))!.arrayBuffer())).toEqual(file);
    expect(site.requests.every((r) => r.path === `/${path}`)).toBe(true); // fetched as a plain public URL

    const hot = await worker(`/${path}`, { redirect: "manual" });
    const hotUrl = new URL(hot.headers.get("location")!);
    expect(hotUrl.origin).toBe(MEDIA);
    expect(hotUrl.pathname).toBe(`/${row.r2_key}`);
  });
});
