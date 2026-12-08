// URL signing shared by the three delivery paths.
//
// R2 (this Worker) and HostBrr (serve.php) use the same scheme:
//   sig = base64url(HMAC-SHA256(key, "<url path>\n<exp>"))
//   url = <base><path>?exp=<unix seconds>&sig=<sig>
// Keep signPath() and hostbrr/public_html/serve.php in sync.

const encoder = new TextEncoder();

export function base64url(bytes: ArrayBuffer | Uint8Array): string {
  const view = bytes instanceof Uint8Array ? bytes : new Uint8Array(bytes);
  let binary = "";
  for (const byte of view) binary += String.fromCharCode(byte);
  return btoa(binary).replace(/\+/g, "-").replace(/\//g, "_").replace(/=+$/, "");
}

function base64urlToString(value: string): string | null {
  try {
    const padded = value.replace(/-/g, "+").replace(/_/g, "/");
    const binary = atob(padded + "=".repeat((4 - (padded.length % 4)) % 4));
    return new TextDecoder().decode(Uint8Array.from(binary, (c) => c.charCodeAt(0)));
  } catch {
    return null;
  }
}

async function hmacSha256(secret: string, message: string): Promise<ArrayBuffer> {
  const key = await crypto.subtle.importKey(
    "raw",
    encoder.encode(secret),
    { name: "HMAC", hash: "SHA-256" },
    false,
    ["sign"],
  );
  return crypto.subtle.sign("HMAC", key, encoder.encode(message));
}

/** Constant-time comparison for values of any length (lengths are hidden by hashing). */
export async function secretsEqual(a: string, b: string): Promise<boolean> {
  const [da, db] = await Promise.all([
    crypto.subtle.digest("SHA-256", encoder.encode(a)),
    crypto.subtle.digest("SHA-256", encoder.encode(b)),
  ]);
  return crypto.subtle.timingSafeEqual(da, db);
}

export async function signPath(secret: string, path: string, exp: number): Promise<string> {
  return base64url(await hmacSha256(secret, `${path}\n${exp}`));
}

export async function signedUrl(baseUrl: string, path: string, exp: number, secret: string): Promise<string> {
  const sig = await signPath(secret, path, exp);
  return `${baseUrl}${path}?exp=${exp}&sig=${sig}`;
}

export type SignatureCheck = "ok" | "expired" | "invalid";

export async function verifySignedUrl(url: URL, secret: string, nowSec: number): Promise<SignatureCheck> {
  const expParam = url.searchParams.get("exp") ?? "";
  const sig = url.searchParams.get("sig");
  if (!/^\d{1,12}$/.test(expParam) || !sig) return "invalid";
  const exp = Number(expParam);
  const expected = await signPath(secret, url.pathname, exp);
  if (!(await secretsEqual(expected, sig))) return "invalid";
  return exp < nowSec ? "expired" : "ok";
}

/**
 * Bunny CDN advanced token authentication (HMAC-SHA256 variant):
 *   token = "HS256-" + base64url(HMAC-SHA256(key, path + expires))
 * No IP binding and no extra signed query parameters.
 */
export async function bunnySignedUrl(baseUrl: string, path: string, exp: number, tokenKey: string): Promise<string> {
  const token = `HS256-${base64url(await hmacSha256(tokenKey, `${path}${exp}`))}`;
  return `${baseUrl}${path}?token=${token}&expires=${exp}`;
}

/** Claims carried by a view token. */
export interface ViewClaims {
  /** Video id. */
  v: string;
  /** Playback session id. */
  s: string;
  iat: number;
  exp: number;
  /** Duration in seconds, when known. */
  d: number | null;
  /** Keyed hash of the viewer id the app passed; absent means "count each playback". */
  u?: string;
  /** Where this playback streams from; only HostBrr playbacks count toward the bandwidth rule. */
  src?: "r2" | "hostbrr" | "bunny";
}

export async function createViewToken(secret: string, claims: ViewClaims): Promise<string> {
  const payload = base64url(encoder.encode(JSON.stringify(claims)));
  // The "view:" prefix keeps these MACs distinct from URL signatures made with the same key.
  return `${payload}.${base64url(await hmacSha256(secret, `view:${payload}`))}`;
}

export async function readViewToken(secret: string, token: string, nowSec: number): Promise<ViewClaims | null> {
  const [payload, sig, extra] = token.split(".");
  if (!payload || !sig || extra !== undefined) return null;
  const expected = base64url(await hmacSha256(secret, `view:${payload}`));
  if (!(await secretsEqual(expected, sig))) return null;
  const json = base64urlToString(payload);
  if (json === null) return null;
  const claims: unknown = JSON.parse(json);
  if (!isViewClaims(claims) || claims.exp < nowSec) return null;
  return claims;
}

function isViewClaims(value: unknown): value is ViewClaims {
  if (typeof value !== "object" || value === null) return false;
  const c = value as Record<string, unknown>;
  return (
    typeof c.v === "string" &&
    typeof c.s === "string" &&
    typeof c.iat === "number" &&
    typeof c.exp === "number" &&
    (c.d === null || typeof c.d === "number") &&
    (c.u === undefined || typeof c.u === "string") &&
    (c.src === undefined || c.src === "r2" || c.src === "hostbrr" || c.src === "bunny")
  );
}

/**
 * Stable, non-reversible key for the viewer id the app passes (a user id or an anonymous
 * cookie id), so distinct viewers can be counted without storing the id itself.
 */
export async function viewerKey(secret: string, viewerId: string): Promise<string> {
  return base64url(await hmacSha256(secret, `viewer:${viewerId}`)).slice(0, 22);
}

export function randomId(bytes = 16): string {
  return base64url(crypto.getRandomValues(new Uint8Array(bytes)));
}
