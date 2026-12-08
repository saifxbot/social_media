// App-side playback lookup with a Cloudflare-independent fallback (Node 18+).
//
// Normally the app asks the media Worker for a playback URL. If Cloudflare is
// unreachable (outage, account suspended), the Worker can't answer, so the app
// signs a URL itself: Bunny when configured (it pulls from HostBrr and caches),
// otherwise HostBrr directly. HostBrr holds every video, so no state is needed.
//
// The app needs its own copy of HOSTBRR_SIGNING_KEY and BUNNY_TOKEN_KEY for this.

import { createHmac } from "node:crypto";

const DEFAULT_TTL_SECONDS = 21600;

/** Same scheme as media-worker/src/signing.ts and hostbrr/public_html/serve.php. */
export function hostbrrUrl({ baseUrl, path, signingKey, ttlSeconds = DEFAULT_TTL_SECONDS, now = Date.now() }) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  const urlPath = `/v/${path}`;
  const sig = createHmac("sha256", signingKey).update(`${urlPath}\n${exp}`).digest("base64url");
  return `${baseUrl}${urlPath}?exp=${exp}&sig=${sig}`;
}

/** Bunny advanced token authentication (HS256), no IP binding. */
export function bunnyUrl({ bunnyBaseUrl, path, tokenKey, ttlSeconds = DEFAULT_TTL_SECONDS, now = Date.now() }) {
  const exp = Math.floor(now / 1000) + ttlSeconds;
  const urlPath = `/v/${path}`;
  const token = `HS256-${createHmac("sha256", tokenKey).update(`${urlPath}${exp}`).digest("base64url")}`;
  return `${bunnyBaseUrl}${urlPath}?token=${token}&expires=${exp}`;
}

/**
 * @param {object} options
 * @param {string} options.workerUrl   e.g. "https://media.example-media.net"
 * @param {string} options.apiKey      the Worker's API_KEY
 * @param {string} options.videoId
 * @param {string} [options.viewer]  stable id of the person watching (user id, or an anonymous
 *        cookie id); lets the Worker count distinct viewers. Without it, all playbacks count as
 *        one viewer. Never a name or an email.
 * @param {{ path: string, box: { baseUrl: string, bunnyBaseUrl?: string } }} options.video
 *        where the master file lives (from your own database)
 * @param {{ hostbrrSigningKey: string, bunnyTokenKey?: string }} options.keys
 * @param {number} [options.timeoutMs]
 * @returns {Promise<object | null>} playback JSON, or null if the video is unknown
 */
export async function getPlayback({ workerUrl, apiKey, videoId, viewer, video, keys, timeoutMs = 2000 }) {
  let res = null;
  try {
    const query = viewer ? `?viewer=${encodeURIComponent(viewer)}` : "";
    res = await fetch(`${workerUrl}/api/playback/${encodeURIComponent(videoId)}${query}`, {
      headers: { authorization: `Bearer ${apiKey}` },
      signal: AbortSignal.timeout(timeoutMs),
    });
  } catch {
    // Network error or timeout: use the fallback below.
  }
  if (res?.ok) return res.json();
  if (res?.status === 404) return null;
  // Other 4xx are configuration mistakes: surface them instead of hiding them.
  if (res && res.status < 500) throw new Error(`media Worker answered ${res.status}`);

  const useBunny = Boolean(video.box.bunnyBaseUrl && keys.bunnyTokenKey);
  const url = useBunny
    ? bunnyUrl({ bunnyBaseUrl: video.box.bunnyBaseUrl, path: video.path, tokenKey: keys.bunnyTokenKey })
    : hostbrrUrl({ baseUrl: video.box.baseUrl, path: video.path, signingKey: keys.hostbrrSigningKey });
  return {
    videoId,
    source: useBunny ? "bunny" : "hostbrr",
    url,
    expiresAt: new Date(Date.now() + DEFAULT_TTL_SECONDS * 1000).toISOString(),
    viewToken: null,
    meaningfulAfterSeconds: null,
    progressIntervalSeconds: null,
    fallback: true,
  };
}
