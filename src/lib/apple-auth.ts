import { createHash, timingSafeEqual } from 'crypto';
import { SignJWT, importPKCS8 } from 'jose';

const APPLE_ISSUER = 'https://appleid.apple.com';
const APPLE_TOKEN_URL = 'https://appleid.apple.com/auth/token';
const APPLE_REVOKE_URL = 'https://appleid.apple.com/auth/revoke';

/** Accepted `aud` values (bundle IDs / Services IDs), comma-separated in APPLE_BUNDLE_ID. */
export function getAppleAudiences(): string[] {
  return (process.env.APPLE_BUNDLE_ID ?? '')
    .split(',')
    .map((id) => id.trim())
    .filter(Boolean);
}

function safeEqual(a: string, b: string): boolean {
  const ab = new TextEncoder().encode(a);
  const bb = new TextEncoder().encode(b);
  return ab.length === bb.length && timingSafeEqual(ab, bb);
}

/**
 * Apple copies the nonce the client handed to ASAuthorizationAppleIDRequest into the token.
 * Clients normally send Apple the SHA-256 hex of the raw nonce, so accept that or the raw value.
 */
export function appleNonceMatches(rawNonce: string, tokenNonce: unknown): boolean {
  if (typeof tokenNonce !== 'string' || !tokenNonce) return false;
  const hashed = createHash('sha256').update(rawNonce).digest('hex');
  return safeEqual(tokenNonce, hashed) || safeEqual(tokenNonce, rawNonce);
}

/** Token exchange / revocation needs a Sign in with Apple key; verification alone does not. */
export function isAppleRevocationConfigured(): boolean {
  return Boolean(
    process.env.APPLE_TEAM_ID &&
      process.env.APPLE_KEY_ID &&
      process.env.APPLE_PRIVATE_KEY &&
      getAppleAudiences().length > 0,
  );
}

async function buildClientSecret(clientId: string): Promise<string> {
  // .env files usually hold the .p8 with literal \n sequences.
  const pem = process.env.APPLE_PRIVATE_KEY!.replace(/\\n/g, '\n');
  const key = await importPKCS8(pem, 'ES256');
  return new SignJWT({})
    .setProtectedHeader({ alg: 'ES256', kid: process.env.APPLE_KEY_ID! })
    .setIssuer(process.env.APPLE_TEAM_ID!)
    .setSubject(clientId)
    .setAudience(APPLE_ISSUER)
    .setIssuedAt()
    .setExpirationTime('5m')
    .sign(key);
}

/** Exchanges the authorizationCode from the client for a refresh token. Returns null on failure. */
export async function exchangeAppleAuthorizationCode(code: string): Promise<string | null> {
  if (!isAppleRevocationConfigured()) return null;
  const clientId = getAppleAudiences()[0];
  try {
    const res = await fetch(APPLE_TOKEN_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: await buildClientSecret(clientId),
        code,
        grant_type: 'authorization_code',
      }),
    });
    if (!res.ok) {
      console.error('[Apple] token exchange failed', res.status, await res.text());
      return null;
    }
    const data = (await res.json()) as { refresh_token?: string };
    return data.refresh_token ?? null;
  } catch (err) {
    console.error('[Apple] token exchange error', err);
    return null;
  }
}

/** Revokes a refresh token (App Store requirement on account deletion). Never throws. */
export async function revokeAppleRefreshToken(refreshToken: string): Promise<boolean> {
  if (!isAppleRevocationConfigured()) {
    console.error('[Apple] revocation skipped: APPLE_TEAM_ID / APPLE_KEY_ID / APPLE_PRIVATE_KEY not configured');
    return false;
  }
  const clientId = getAppleAudiences()[0];
  try {
    const res = await fetch(APPLE_REVOKE_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: new URLSearchParams({
        client_id: clientId,
        client_secret: await buildClientSecret(clientId),
        token: refreshToken,
        token_type_hint: 'refresh_token',
      }),
    });
    if (!res.ok) {
      console.error('[Apple] revoke failed', res.status, await res.text());
      return false;
    }
    return true;
  } catch (err) {
    console.error('[Apple] revoke error', err);
    return false;
  }
}
