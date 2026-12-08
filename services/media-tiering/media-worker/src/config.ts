import { signedUrl } from "./signing";
import type { Policy } from "./policy";

export interface Box {
  /** DNS-only HTTPS hostname of the StorageBox (never proxied through Cloudflare). */
  baseUrl: string;
  /** Bunny pull zone whose origin is this box. Optional until failover is set up. */
  bunnyBaseUrl?: string;
  /**
   * A public site rather than the signed gate: files are fetched as <baseUrl>/<path>, unsigned,
   * because the site already serves them to anyone. Used for the imported YouTube library
   * (the "library" box), whose files stay where the import put them.
   */
  public?: boolean;
}

/** The box of the imported YouTube library (a public site, see Box.public). */
export const LIBRARY_BOX = "library";

/**
 * A library file as the import stored it: `<creator uuid>/videos/<video uuid>/<stem>.<ext>`.
 * Only these paths are served from the library box while not registered, so the Worker can't
 * be used to redirect to anything else on that site.
 */
const UUID = "[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}";
export const LIBRARY_PATH_RE = new RegExp(`^${UUID}/videos/${UUID}/[A-Za-z0-9-]+\\.(?:mp4|m4v|mov|webm|mkv)$`, "i");

/**
 * URL of a file on a box: on the gate, `/v/<path>` signed until `exp`; on a public site, the
 * plain file URL.
 */
export async function boxFileUrl(env: Env, box: Box, path: string, exp: number): Promise<string> {
  if (box.public) return `${box.baseUrl}/${path}`;
  return signedUrl(box.baseUrl, `/v/${path}`, exp, env.HOSTBRR_SIGNING_KEY);
}

export function getBox(env: Env, name: string): Box | undefined {
  const boxes: Record<string, Box> = env.HOSTBRR_BOXES;
  return Object.hasOwn(boxes, name) ? boxes[name] : undefined;
}

export function getPolicy(env: Env): Policy {
  return env.POLICY;
}

const SECRETS = ["API_KEY", "MEDIA_SIGNING_KEY", "HOSTBRR_SIGNING_KEY", "BUNNY_TOKEN_KEY"] as const;

/** Why the secrets can't be used (unset, or too short to be random), or null when they are fine. */
export function secretsProblem(env: Env): string | null {
  for (const name of SECRETS) {
    const value: unknown = env[name];
    if (typeof value !== "string" || value.length < 32) return `${name} must be a random value of at least 32 characters`;
  }
  return null;
}

export function allowedOrigin(env: Env, origin: string | null): string | null {
  if (!origin) return null;
  return env.ALLOWED_ORIGINS.split(",").some((o) => o.trim() === origin) ? origin : null;
}

export const VIDEO_ID_RE = /^[A-Za-z0-9_-]{1,128}$/;

// Path segments may not start with "." so "..", hidden files and "//" are impossible.
// The same pattern is enforced by hostbrr/public_html/serve.php.
export const BOX_PATH_RE = /^[A-Za-z0-9_-][A-Za-z0-9._-]*(?:\/[A-Za-z0-9_-][A-Za-z0-9._-]*)*$/;

export const CONTENT_TYPES: Record<string, string> = {
  mp4: "video/mp4",
  m4v: "video/mp4",
  mov: "video/quicktime",
  webm: "video/webm",
  mkv: "video/x-matroska",
  mp3: "audio/mpeg",
  m4a: "audio/mp4",
};

export function extensionOf(path: string): string {
  const dot = path.lastIndexOf(".");
  return dot > path.lastIndexOf("/") ? path.slice(dot + 1).toLowerCase() : "";
}

/** R2 key for a given promotion. The generation makes every copy's key unique. */
export function r2KeyFor(videoId: string, generation: number, path: string): string {
  return `v/${videoId}/${generation}.${extensionOf(path)}`;
}

export const R2_KEY_RE = /^v\/([A-Za-z0-9_-]{1,128})\/(\d+)\.([a-z0-9]{1,8})$/;
