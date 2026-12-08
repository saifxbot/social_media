// The media router: GET/HEAD /media/<path> (vault files) and /<library path> (the imported
// YouTube library, `<creator>/videos/<video>/<stem>.mp4`) on the media domain.
//
// Library videos are registered on their first watch (by the app, see the README), not in
// advance. Until then they are cold by definition, so an unregistered library path is
// redirected to the file on the library box (the public site) without touching the database
// beyond the lookup.
//
// The app builds every video URL as <MEDIA_BASE_URL>/<path on the box>, the same shape as
// a CDN URL, so nothing in the app stores tier-specific URLs. Each request is answered
// with a redirect to wherever the file is served from right now (HostBrr, R2, or the
// Bunny failover), signed for one playback-URL lifetime. The redirect itself is cached by
// the browser for a few minutes so seeking doesn't come back here on every range request.

import { BOX_PATH_RE, getBox, getPolicy, LIBRARY_BOX, LIBRARY_PATH_RE } from "./config";
import { getDeliveryState, getVideoByPath } from "./db";
import { buildPlaybackUrl, chooseSource } from "./delivery";
import { applyCors, preflight } from "./http";
import { canAutoPromote, promotesOnUpload } from "./policy";
import { startPromotion } from "./promote";

export const ROUTED_PREFIX = "/media/";
const REDIRECT_CACHE_SECONDS = 300;

export async function routeMedia(request: Request, env: Env, ctx: ExecutionContext, url: URL): Promise<Response> {
  if (request.method === "OPTIONS") return preflight(request, env, "GET, HEAD", "Range");
  if (request.method !== "GET" && request.method !== "HEAD") {
    return new Response("method not allowed", { status: 405, headers: { allow: "GET, HEAD, OPTIONS" } });
  }

  const path = url.pathname.slice(1); // "media/<name>_720p.mp4", exactly as stored on the box
  if (path.length > 512 || !BOX_PATH_RE.test(path)) return new Response("not found", { status: 404 });
  const [video, state] = await Promise.all([getVideoByPath(env.DB, path), getDeliveryState(env.DB)]);
  const box = video ? getBox(env, video.box) : undefined;
  if (!video) {
    // Not registered yet: a library file streams straight from the library box (files.islamicapps.ai).
    const library = LIBRARY_PATH_RE.test(path) ? getBox(env, LIBRARY_BOX) : undefined;
    if (!library?.public) return new Response("not found", { status: 404 });
    return redirect(request, env, `${library.baseUrl}/${path}`);
  }
  if (!box) return new Response("not found", { status: 404 });

  const policy = getPolicy(env);
  const now = Date.now();
  // With recentPromotion "upload", a recent video still on HostBrr (registered before R2 was
  // reachable, or its copy failed earlier) gets another chance on first play.
  if (promotesOnUpload(policy, video.published_at, now) && canAutoPromote(video, now)) {
    ctx.waitUntil(startPromotion(env, video.id, "recent"));
  }

  const exp = Math.floor(now / 1000) + policy.playbackTtlSeconds;
  return redirect(request, env, await buildPlaybackUrl(env, video, chooseSource(video, state, box), exp));
}

/** Whether a request path is one the media router serves: /media/... or a library file. */
export function isRoutedPath(pathname: string): boolean {
  return pathname.startsWith(ROUTED_PREFIX) || LIBRARY_PATH_RE.test(pathname.slice(1));
}

function redirect(request: Request, env: Env, location: string): Response {
  const headers = new Headers({ location, "cache-control": `private, max-age=${REDIRECT_CACHE_SECONDS}` });
  applyCors(headers, request, env);
  return new Response(null, { status: 302, headers });
}
