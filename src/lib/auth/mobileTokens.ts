import { createHash, randomBytes } from 'crypto';
import { encode } from 'next-auth/jwt';
import prisma from '@/lib/prisma/prisma';

export const ACCESS_TOKEN_TTL_SECONDS = 24 * 60 * 60;
export const REFRESH_TOKEN_TTL_MS = 30 * 24 * 60 * 60 * 1000;

interface AccessTokenUser {
  id: string;
  email: string | null;
  name: string | null;
  image: string | null;
  moderationStatus: string;
  suspendedUntil: Date | null;
}

// Same salt NextAuth uses for session tokens so decode() works consistently
function sessionSalt() {
  return process.env.NODE_ENV === 'production' ? '__Secure-authjs.session-token' : 'authjs.session-token';
}

export function hashRefreshToken(token: string): string {
  return createHash('sha256').update(token).digest('hex');
}

export async function issueAccessToken(user: AccessTokenUser, loginAt: number = Date.now()) {
  const token = await encode({
    token: {
      sub: user.id,
      email: user.email,
      name: user.name,
      picture: user.image,
      moderationStatus: user.moderationStatus,
      suspendedUntil: user.suspendedUntil,
      // Lets an admin session revoke sign this token out (sanctionCache.ts).
      loginAt,
    },
    secret: process.env.AUTH_SECRET!,
    salt: sessionSalt(),
    maxAge: ACCESS_TOKEN_TTL_SECONDS,
  });
  return { token, expiresAt: new Date(Date.now() + ACCESS_TOKEN_TTL_SECONDS * 1000) };
}

/** Creates a refresh token; only its hash is stored, so the returned value can't be recovered later. */
export async function issueRefreshToken(userId: string) {
  const token = randomBytes(48).toString('base64url');
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_TTL_MS);
  await prisma.refreshToken.create({ data: { token: hashRefreshToken(token), userId, expiresAt } });
  return { token, expiresAt };
}
