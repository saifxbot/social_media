import { boxFileUrl, getBox, type Box } from "./config";
import type { DeliveryState, VideoRow } from "./db";
import { bunnySignedUrl, signedUrl } from "./signing";

export type Source = "r2" | "hostbrr" | "bunny";

/**
 * Where a playback should come from.
 *
 * - Manual override "bunny" / "hostbrr" wins (failover switch).
 * - Hot videos come from R2 while R2 is healthy.
 * - When R2 is degraded, hot videos go to Bunny (which pulls from HostBrr and
 *   caches), so popular traffic doesn't land on HostBrr's bandwidth directly.
 * - Everything else streams straight from HostBrr.
 */
export function chooseSource(
  video: Pick<VideoRow, "tier" | "r2_key" | "r2_source" | "box" | "size_bytes" | "path">,
  state: DeliveryState,
  box: Box,
): Source {
  const bunnyOrHostbrr: Source = box.bunnyBaseUrl ? "bunny" : "hostbrr";
  if (state.mode === "bunny") return bunnyOrHostbrr;
  if (state.mode === "hostbrr") return "hostbrr";
  // Only a copy of the file registered now (see CURRENT_SOURCE in db.ts), never a replaced one.
  const copyIsCurrent = video.r2_key !== null && video.r2_source === `${video.box}|${video.size_bytes}|${video.path}`;
  if (video.tier === "hot" && copyIsCurrent) return state.health.degraded ? bunnyOrHostbrr : "r2";
  return "hostbrr";
}

export async function buildPlaybackUrl(env: Env, video: VideoRow, source: Source, exp: number): Promise<string> {
  const box = getBox(env, video.box);
  if (!box) throw new Error(`video ${video.id} is on unknown box "${video.box}"`);
  // A gate box serves /v/<path> (signed); a public box serves the file at its own path.
  const hostbrrPath = box.public ? `/${video.path}` : `/v/${video.path}`;
  switch (source) {
    case "r2":
      if (!video.r2_key) throw new Error(`video ${video.id} has no R2 copy`);
      return signedUrl(env.MEDIA_BASE_URL, `/${video.r2_key}`, exp, env.MEDIA_SIGNING_KEY);
    case "hostbrr":
      return boxFileUrl(env, box, video.path, exp);
    case "bunny":
      if (!box.bunnyBaseUrl) throw new Error(`box "${video.box}" has no Bunny pull zone`);
      return bunnySignedUrl(box.bunnyBaseUrl, hostbrrPath, exp, env.BUNNY_TOKEN_KEY);
  }
}
