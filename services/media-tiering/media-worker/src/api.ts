// JSON API.
//
// Called by the app backend with "Authorization: Bearer <API_KEY>":
//   PUT    /api/videos/:id            register or update a video (file already on HostBrr);
//                                     ?ifAbsent=1 registers only if the id is new, never updates
//   GET    /api/videos/:id            tier, view count, last error
//   DELETE /api/videos/:id            forget a video and drop its R2 copy
//   POST   /api/videos/:id/promote    copy to R2 now
//   POST   /api/videos/:id/demote     stop serving from R2
//   GET    /api/playback/:id          signed URL + view token for one playback (?viewer=<opaque id>)
//   POST   /api/views/report          {"path": "media/x_720p.mp4", "viewer": "...", "watchedSeconds": 95}
//   GET    /api/delivery              failover mode and R2 health
//   PUT    /api/delivery              {"mode": "auto" | "hostbrr" | "bunny"}
//
// Called by the browser player (no API key, authenticated by the view token):
//   POST   /api/views                 {"token": "...", "watchedSeconds": 31.5}
//
// Public: GET/HEAD /media/<path> and /<library path> redirect to the current source (see route.ts).

import { BOX_PATH_RE, CONTENT_TYPES, extensionOf, getBox, getPolicy, VIDEO_ID_RE } from "./config";
import {
  cancelDemotion,
  deleteVideo,
  getDeliveryState,
  getVideo,
  getVideoByPath,
  insertVideoIfAbsent,
  isDeliveryMode,
  markDemoting,
  parseDeliverySettings,
  putSetting,
  recordProgress,
  selectDeliverySettings,
  selectVideo,
  upsertVideo,
  windowStats,
  type ProgressResult,
  type VideoInput,
  type VideoRow,
} from "./db";
import { buildPlaybackUrl, chooseSource } from "./delivery";
import { HttpError, json, log, preflight, readJson } from "./http";
import {
  canAutoPromote,
  DAY_MS,
  dayNumber,
  demotionGraceMs,
  isRecent,
  meaningfulAfterSeconds,
  PROGRESS_INTERVAL_SECONDS,
  promotesOnUpload,
  shouldPromote,
  windowStartDay,
} from "./policy";
import { startPromotion } from "./promote";
import { createViewToken, randomId, readViewToken, secretsEqual, viewerKey } from "./signing";

/** Allowance for clock differences when comparing watched time with token age. */
const CLOCK_SLACK_SECONDS = 5;
/** The one viewer all playbacks without a viewer id count as (GET /api/playback/:id without ?viewer=). */
const PLAYBACK_WITHOUT_VIEWER = "playback-without-viewer";

export async function handleApi(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  const path = url.pathname;

  if (path === "/api/views") {
    if (request.method === "OPTIONS") return preflight(request, env, "POST", "Content-Type");
    if (request.method !== "POST") throw new HttpError(405, "method not allowed");
    return recordView(request, env, ctx);
  }

  await requireApiKey(request, env);

  if (path === "/api/views/report") {
    if (request.method !== "POST") throw new HttpError(405, "method not allowed");
    return reportView(request, env, ctx);
  }

  if (path === "/api/delivery") {
    if (request.method === "GET") return json(await getDeliveryState(env.DB));
    if (request.method === "PUT") return setDeliveryMode(request, env);
    throw new HttpError(405, "method not allowed");
  }

  const playback = /^\/api\/playback\/([^/]+)$/.exec(path);
  if (playback) {
    if (request.method !== "GET") throw new HttpError(405, "method not allowed");
    return createPlayback(env, ctx, videoIdParam(playback[1]), viewerParam(url));
  }

  const videoRoute = /^\/api\/videos\/([^/]+)(\/promote|\/demote)?$/.exec(path);
  if (videoRoute) {
    const id = videoIdParam(videoRoute[1]);
    const action = videoRoute[2];
    if (action === "/promote" && request.method === "POST") return forcePromote(env, id);
    if (action === "/demote" && request.method === "POST") return forceDemote(env, id);
    if (!action && request.method === "PUT") {
      if (url.searchParams.get("ifAbsent") === "1") return registerVideoIfAbsent(request, env, id);
      return registerVideo(request, env, ctx, id);
    }
    if (!action && request.method === "GET") return describeVideo(env, id);
    if (!action && request.method === "DELETE") return removeVideo(env, id, url);
    throw new HttpError(405, "method not allowed");
  }

  throw new HttpError(404, "not found");
}

async function requireApiKey(request: Request, env: Env): Promise<void> {
  const header = request.headers.get("authorization") ?? "";
  const token = header.startsWith("Bearer ") ? header.slice(7) : "";
  if (!token || !(await secretsEqual(token, env.API_KEY))) throw new HttpError(401, "unauthorized");
}

function videoIdParam(raw: string | undefined): string {
  const id = raw ?? "";
  if (!VIDEO_ID_RE.test(id)) throw new HttpError(400, "invalid video id");
  return id;
}

/** Opaque id of the person watching (user id, or an anonymous cookie id); optional. */
function viewerParam(url: URL): string | null {
  const viewer = url.searchParams.get("viewer");
  if (viewer === null || viewer === "") return null;
  if (viewer.length > 200) throw new HttpError(400, "viewer must be at most 200 characters");
  return viewer;
}

// ---- videos ----

async function registerVideo(request: Request, env: Env, ctx: ExecutionContext, id: string): Promise<Response> {
  const input = parseVideoInput(env, id, await readJson(request));
  const now = Date.now();
  // A new box, path or size means a new file: the R2 copy is of the old one. Viewers go
  // back to HostBrr now, and cancelDemotion() will refuse to revive the stale copy.
  const { video, created, replacedCopy } = await upsertVideo(env.DB, input, now, now + demotionGraceMs(getPolicy(env)));
  if (replacedCopy) log("video_replaced_demoted", { videoId: id });

  if (promotesOnUpload(getPolicy(env), video.published_at, now) && canAutoPromote(video, now)) {
    ctx.waitUntil(startPromotion(env, id, "recent"));
  }
  return json(await describe(env, (await getVideo(env.DB, id)) ?? video), created ? 201 : 200);
}

/**
 * First-watch registration (library videos): creates the video if its id is new and otherwise
 * leaves it exactly as it is, so registering the same video twice writes it once. 201 when
 * created, 200 with the existing video otherwise. Never starts a copy: promotion follows the
 * view rules like any other video.
 */
async function registerVideoIfAbsent(request: Request, env: Env, id: string): Promise<Response> {
  const input = parseVideoInput(env, id, await readJson(request));
  const { video, created } = await insertVideoIfAbsent(env.DB, input, Date.now());
  if (created) log("video_registered_on_first_watch", { videoId: id, path: video.path });
  return json(await describe(env, video), created ? 201 : 200);
}

function parseVideoInput(env: Env, id: string, body: unknown): VideoInput {
  if (typeof body !== "object" || body === null) throw new HttpError(400, "body must be a JSON object");
  const b = body as Record<string, unknown>;

  if (typeof b.box !== "string" || !getBox(env, b.box)) throw new HttpError(400, "box must name a configured HostBrr box");
  if (typeof b.path !== "string" || b.path.length > 512 || !BOX_PATH_RE.test(b.path)) {
    throw new HttpError(400, "path must be a relative file path like 2026/10/87531.mp4");
  }
  const ext = extensionOf(b.path);
  if (!Object.hasOwn(CONTENT_TYPES, ext)) {
    throw new HttpError(400, `unsupported file extension; use one of ${Object.keys(CONTENT_TYPES).join(", ")}`);
  }
  if (typeof b.sizeBytes !== "number" || !Number.isSafeInteger(b.sizeBytes) || b.sizeBytes <= 0) {
    throw new HttpError(400, "sizeBytes must be a positive integer");
  }
  const durationSec = b.durationSec ?? null;
  if (durationSec !== null && (typeof durationSec !== "number" || !(durationSec > 0))) {
    throw new HttpError(400, "durationSec must be a positive number");
  }
  // The type always comes from the extension, never from the caller: R2 serves the copy with
  // it, and a type like text/html would turn an uploaded file into a page on the media domain.
  const contentType = CONTENT_TYPES[ext]!;
  if (b.contentType !== undefined && b.contentType !== contentType) {
    throw new HttpError(400, `contentType must be omitted or "${contentType}" for .${ext} files`);
  }
  const publishedAt = b.publishedAt === undefined ? Date.now() : Date.parse(String(b.publishedAt));
  if (Number.isNaN(publishedAt)) throw new HttpError(400, "publishedAt must be an ISO 8601 date");
  // A date far ahead would keep a video "recent" (never demoted) for that long.
  if (publishedAt > Date.now() + DAY_MS) throw new HttpError(400, "publishedAt can't be in the future");

  return { id, box: b.box, path: b.path, sizeBytes: b.sizeBytes, durationSec, contentType, publishedAt };
}

async function describeVideo(env: Env, id: string): Promise<Response> {
  const video = await getVideo(env.DB, id);
  if (!video) throw new HttpError(404, "video not found");
  return json(await describe(env, video));
}

async function describe(env: Env, video: VideoRow) {
  const policy = getPolicy(env);
  const stats = await windowStats(env.DB, video.id, windowStartDay(policy, Date.now()));
  return {
    id: video.id,
    box: video.box,
    path: video.path,
    sizeBytes: video.size_bytes,
    durationSec: video.duration_sec,
    contentType: video.content_type,
    publishedAt: new Date(video.published_at).toISOString(),
    tier: video.tier,
    r2Key: video.r2_key,
    tierChangedAt: new Date(video.tier_changed_at).toISOString(),
    demoteAfter: video.demote_after ? new Date(video.demote_after).toISOString() : null,
    lastMeaningfulViewAt: video.last_view_at ? new Date(video.last_view_at).toISOString() : null,
    meaningfulViewsInWindow: stats.views,
    viewersInWindow: stats.viewers,
    hostbrrBytesInWindow: stats.hostbrrBytes,
    promoteFailures: video.promote_failures,
    lastError: video.last_error,
  };
}

async function removeVideo(env: Env, id: string, url: URL): Promise<Response> {
  const path = url.searchParams.get("path");
  if (path === null) throw new HttpError(400, "pass the registered file: DELETE /api/videos/:id?path=<path>");
  const result = await deleteVideo(env.DB, id, path);
  if (result === "missing") throw new HttpError(404, "video not found");
  if (result === "other-path") throw new HttpError(409, "video is registered for another file");
  const { deleted } = result;
  // An in-flight promotion notices the row is gone and discards its own copy.
  if (deleted.r2_key) await env.MEDIA.delete(deleted.r2_key);
  log("video_deleted", { videoId: id, hadCopy: deleted.r2_key !== null });
  return new Response(null, { status: 204 });
}

async function forcePromote(env: Env, id: string): Promise<Response> {
  const video = await getVideo(env.DB, id);
  if (!video) throw new HttpError(404, "video not found");
  if (video.tier === "demoting") await cancelDemotion(env.DB, id, Date.now());
  if (video.tier === "cold") await startPromotion(env, id, "manual");
  return json(await describe(env, (await getVideo(env.DB, id)) ?? video));
}

async function forceDemote(env: Env, id: string): Promise<Response> {
  const video = await getVideo(env.DB, id);
  if (!video) throw new HttpError(404, "video not found");
  const now = Date.now();
  if (video.tier === "hot") await markDemoting(env.DB, id, now + demotionGraceMs(getPolicy(env)), now);
  return json(await describe(env, (await getVideo(env.DB, id)) ?? video));
}

// ---- playback & views ----

async function createPlayback(env: Env, ctx: ExecutionContext, id: string, viewer: string | null): Promise<Response> {
  const [videoResult, settingsResult] = await env.DB.batch([selectVideo(env.DB, id), selectDeliverySettings(env.DB)]);
  const video = videoResult?.results[0] as VideoRow | undefined;
  if (!video) throw new HttpError(404, "video not found");
  const box = getBox(env, video.box);
  if (!box) throw new Error(`video ${id} is on unknown box "${video.box}"`);

  const policy = getPolicy(env);
  const now = Date.now();
  const nowSec = Math.floor(now / 1000);
  const exp = nowSec + policy.playbackTtlSeconds;
  const state = parseDeliverySettings((settingsResult?.results ?? []) as Array<{ key: string; value: string }>);
  const source = chooseSource(video, state, box);

  // With recentPromotion "upload", a recent video that is still cold (e.g. registered before
  // this service existed, or its copy failed earlier) gets another chance on first play.
  if (promotesOnUpload(policy, video.published_at, now) && canAutoPromote(video, now)) {
    ctx.waitUntil(startPromotion(env, id, "recent"));
  }

  const viewToken = await createViewToken(env.MEDIA_SIGNING_KEY, {
    v: id,
    s: randomId(),
    iat: nowSec,
    exp,
    d: video.duration_sec,
    ...(viewer !== null ? { u: await viewerKey(env.MEDIA_SIGNING_KEY, viewer) } : {}),
    src: source,
  });
  // Progress reports only matter while HostBrr bandwidth is being spent and can be estimated.
  const reportsProgress = source === "hostbrr" && policy.promoteBytesFactor > 0 && video.duration_sec !== null;

  return json({
    videoId: id,
    source,
    url: await buildPlaybackUrl(env, video, source, exp),
    expiresAt: new Date(exp * 1000).toISOString(),
    viewToken,
    meaningfulAfterSeconds: meaningfulAfterSeconds(policy, video.duration_sec),
    progressIntervalSeconds: reportsProgress ? PROGRESS_INTERVAL_SECONDS : null,
  });
}

async function recordView(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  // sendBeacon posts text/plain, so parse the body as JSON regardless of type.
  const body = await readJson(request, 4096);
  if (typeof body !== "object" || body === null) throw new HttpError(400, "body must be a JSON object");
  const { token, watchedSeconds } = body as Record<string, unknown>;
  if (typeof token !== "string" || typeof watchedSeconds !== "number" || !(watchedSeconds >= 0)) {
    throw new HttpError(400, "expected {token, watchedSeconds}");
  }

  const now = Date.now();
  const nowSec = Math.floor(now / 1000);
  const claims = await readViewToken(env.MEDIA_SIGNING_KEY, token, nowSec);
  if (!claims) throw new HttpError(403, "invalid or expired view token");

  // Nobody can have watched longer than the token has existed.
  if (watchedSeconds > nowSec - claims.iat + CLOCK_SLACK_SECONDS) {
    throw new HttpError(422, "watchedSeconds exceeds time since playback started");
  }

  const policy = getPolicy(env);
  // Only playbacks streamed from HostBrr spend its bandwidth; estimate it from the share watched.
  const size = claims.src === "hostbrr" && claims.d ? (await getVideo(env.DB, claims.v))?.size_bytes : undefined;
  const result = await recordProgress(env.DB, {
    sessionId: claims.s,
    videoId: claims.v,
    // Playbacks requested without a viewer id can't be told apart, so they count as one viewer.
    viewer: claims.u ?? PLAYBACK_WITHOUT_VIEWER,
    // A video left looping for hours counts once, like a report from the app.
    watched: claims.d ? Math.min(watchedSeconds, claims.d * 1.2 + CLOCK_SLACK_SECONDS) : watchedSeconds,
    capBySessionAge: false, // checked against the token's age above
    startedAt: claims.iat * 1000,
    meaningfulAfter: meaningfulAfterSeconds(policy, claims.d),
    bytesPerSecond: size && claims.d ? size / claims.d : 0,
    policy,
    now,
    windowStart: windowStartDay(policy, now),
  });
  return json(applyPromotionRules(env, ctx, claims.v, result, now));
}

/** Promote (or rescue from demotion) when the window stats call for it; answer the reporter. */
function applyPromotionRules(env: Env, ctx: ExecutionContext, videoId: string, result: ProgressResult, now: number) {
  if (result.status === "stale" || !result.video) return { counted: false };
  const policy = getPolicy(env);
  const recent = isRecent(policy, result.video.published_at, now);
  const trigger = result.stats && shouldPromote(policy, result.stats, result.video.size_bytes, recent);
  if (trigger) {
    if (canAutoPromote(result.video, now)) ctx.waitUntil(startPromotion(env, videoId, trigger));
    else if (result.video.tier === "demoting") ctx.waitUntil(cancelDemotion(env.DB, videoId, now));
  }
  if (result.alreadyMeaningful) return { counted: false, reason: "already counted" };
  if (result.viewerLimited) return { counted: false, reason: "viewer limit" };
  return { counted: result.becameMeaningful };
}

/**
 * Progress reported by the app backend (API key) for a video it addresses by path, relayed
 * from its players. One session per viewer, video and day: replays the same day neither add
 * a viewer nor re-count bandwidth. The session's first report is its start, and it can't
 * have watched longer than it has existed (see recordProgress).
 */
async function reportView(request: Request, env: Env, ctx: ExecutionContext): Promise<Response> {
  const body = await readJson(request, 4096);
  if (typeof body !== "object" || body === null) throw new HttpError(400, "body must be a JSON object");
  const { path, viewer, watchedSeconds } = body as Record<string, unknown>;
  if (typeof path !== "string" || path.length > 512 || !BOX_PATH_RE.test(path)) throw new HttpError(400, "invalid path");
  if (typeof viewer !== "string" || viewer === "" || viewer.length > 200) throw new HttpError(400, "invalid viewer");
  if (typeof watchedSeconds !== "number" || !(watchedSeconds >= 0)) throw new HttpError(400, "invalid watchedSeconds");

  const [video, state] = await Promise.all([getVideoByPath(env.DB, path), getDeliveryState(env.DB)]);
  const box = video ? getBox(env, video.box) : undefined;
  if (!video || !box) throw new HttpError(404, "video not found");

  const policy = getPolicy(env);
  const now = Date.now();
  const key = await viewerKey(env.MEDIA_SIGNING_KEY, viewer);
  // Positions can overshoot a little (seeking past the end); never beyond the video itself.
  const cap = video.duration_sec ? video.duration_sec * 1.2 + CLOCK_SLACK_SECONDS : 6 * 3600;
  const fromHostbrr = chooseSource(video, state, box) === "hostbrr";
  const result = await recordProgress(env.DB, {
    sessionId: `app:${key}:${video.id}:${dayNumber(now)}`,
    videoId: video.id,
    viewer: key,
    watched: Math.min(watchedSeconds, cap),
    capBySessionAge: true,
    meaningfulAfter: meaningfulAfterSeconds(policy, video.duration_sec),
    bytesPerSecond: fromHostbrr && video.duration_sec ? video.size_bytes / video.duration_sec : 0,
    policy,
    now,
    windowStart: windowStartDay(policy, now),
  });
  return json(applyPromotionRules(env, ctx, video.id, result, now));
}

// ---- failover switch ----

async function setDeliveryMode(request: Request, env: Env): Promise<Response> {
  const body = await readJson(request);
  const mode = typeof body === "object" && body !== null ? (body as Record<string, unknown>).mode : undefined;
  if (!isDeliveryMode(mode)) throw new HttpError(400, 'mode must be "auto", "hostbrr" or "bunny"');
  await putSetting(env.DB, "delivery_mode", mode, Date.now());
  log("delivery_mode_changed", { mode });
  return json(await getDeliveryState(env.DB));
}
