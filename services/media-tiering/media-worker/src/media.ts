// Serves hot videos from R2: GET/HEAD /v/<videoId>/<generation>.<ext>?exp=&sig=
//
// If R2 errors or the copy is missing, the viewer is redirected to the same
// video on Bunny/HostBrr instead of getting a broken player.

import { getBox, R2_KEY_RE } from "./config";
import { getDeliveryState, getVideo, markCopyMissing } from "./db";
import { buildPlaybackUrl, chooseSource } from "./delivery";
import { applyCors, logError, preflight } from "./http";
import { verifySignedUrl } from "./signing";

const EXPOSE = "Content-Length, Content-Range, Accept-Ranges, ETag";

export async function serveMedia(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  if (request.method === "OPTIONS") return preflight(request, env, "GET, HEAD", "Range");
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("method not allowed", { status: 405, headers: { allow: "GET, HEAD, OPTIONS" } });
  }

  const key = url.pathname.slice(1);
  const match = R2_KEY_RE.exec(key);
  if (!match) return new Response("not found", { status: 404 });
  const videoId = match[1]!;

  const nowSec = Math.floor(Date.now() / 1000);
  const check = await verifySignedUrl(url, env.MEDIA_SIGNING_KEY, nowSec);
  if (check !== "ok") return new Response(check === "expired" ? "link expired" : "forbidden", { status: 403 });
  const exp = Number(url.searchParams.get("exp"));

  const range = request.method === "GET" ? parseRange(request.headers.get("range")) : undefined;

  let object: R2Object | R2ObjectBody | null;
  try {
    object =
      request.method === "HEAD"
        ? await env.MEDIA.head(key)
        : await env.MEDIA.get(key, { range, onlyIf: request.headers });
  } catch (err) {
    if (range && isRangeError(err)) return rangeNotSatisfiable(request, env, key);
    logError("r2_read_failed", err, { key });
    return fallbackRedirect(request, env, videoId, exp);
  }

  if (object === null) {
    logError("r2_copy_missing", new Error("object not found"), { key });
    // Pick the redirect while the row still says "hot", then reset it.
    const redirect = await fallbackRedirect(request, env, videoId, exp);
    ctx.waitUntil(markCopyMissing(env.DB, videoId, key, Date.now()));
    return redirect;
  }

  const headers = new Headers();
  object.writeHttpMetadata(headers);
  headers.set("etag", object.httpEtag);
  headers.set("last-modified", object.uploaded.toUTCString());
  headers.set("accept-ranges", "bytes");
  headers.set("cache-control", "private, max-age=3600");
  headers.set("x-content-type-options", "nosniff");
  applyCors(headers, request, env, EXPOSE);

  if (request.method === "HEAD") {
    headers.set("content-length", String(object.size));
    return new Response(null, { status: 200, headers });
  }

  if (!hasBody(object)) {
    // A conditional header (If-None-Match, If-Match, ...) did not pass.
    const failedMatch = request.headers.has("if-match") || request.headers.has("if-unmodified-since");
    return new Response(null, { status: failedMatch ? 412 : 304, headers });
  }

  if (!range) return new Response(object.body, { status: 200, headers });

  const { start, end } = resolveRange(object.range ?? range, object.size);
  headers.set("content-range", `bytes ${start}-${end}/${object.size}`);
  return new Response(object.body, { status: 206, headers });
}

/**
 * Parse a single-range "bytes=" header. Anything else (multiple ranges,
 * other units, garbage) is ignored and the whole object is served, which
 * RFC 9110 allows.
 */
export function parseRange(header: string | null): R2Range | undefined {
  if (!header) return undefined;
  const m = /^bytes=(\d*)-(\d*)$/.exec(header.trim());
  if (!m) return undefined;
  const [, from = "", to = ""] = m;
  if (from === "" && to === "") return undefined;
  if (from === "") {
    const suffix = Number(to);
    return suffix > 0 ? { suffix } : undefined;
  }
  const offset = Number(from);
  if (to === "") return { offset };
  const end = Number(to);
  return end < offset ? undefined : { offset, length: end - offset + 1 };
}

/** Inclusive byte positions actually returned for `range` on an object of `size` bytes. */
export function resolveRange(range: R2Range, size: number): { start: number; end: number } {
  // R2 reports ranges with every key present, unused ones set to undefined.
  const { offset, length, suffix } = range as Partial<{ offset: number; length: number; suffix: number }>;
  if (suffix !== undefined) {
    const n = Math.min(suffix, size);
    return { start: size - n, end: size - 1 };
  }
  const start = offset ?? 0;
  const end = length === undefined ? size - 1 : Math.min(start + length, size) - 1;
  return { start, end };
}

function hasBody(object: R2Object | R2ObjectBody): object is R2ObjectBody {
  // On a failed precondition R2 returns the object's metadata without a body.
  return "body" in object && (object as R2ObjectBody).body != null;
}

function isRangeError(err: unknown): boolean {
  return err instanceof Error && /range/i.test(err.message);
}

async function rangeNotSatisfiable(request: Request, env: Env, key: string): Promise<Response> {
  const head = await env.MEDIA.head(key);
  const headers = new Headers();
  if (head) headers.set("content-range", `bytes */${head.size}`);
  applyCors(headers, request, env, EXPOSE);
  return new Response(null, { status: 416, headers });
}

/** Send the viewer to the same video on Bunny (or HostBrr), keeping the original expiry. */
async function fallbackRedirect(request: Request, env: Env, videoId: string, exp: number): Promise<Response> {
  try {
    const [video, state] = await Promise.all([getVideo(env.DB, videoId), getDeliveryState(env.DB)]);
    const box = video ? getBox(env, video.box) : undefined;
    if (!video || !box) return new Response("not found", { status: 404 });
    // Pretend R2 is degraded so a hot video goes to Bunny when one is configured.
    const source = chooseSource(video, { ...state, health: { ...state.health, degraded: true } }, box);
    const location = await buildPlaybackUrl(env, video, source === "r2" ? "hostbrr" : source, exp);
    const headers = new Headers({ location, "cache-control": "no-store" });
    applyCors(headers, request, env);
    return new Response(null, { status: 302, headers });
  } catch (err) {
    logError("fallback_failed", err, { videoId });
    return new Response("temporarily unavailable", { status: 503, headers: { "retry-after": "5" } });
  }
}
