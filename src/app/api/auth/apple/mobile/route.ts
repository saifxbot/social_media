import { NextRequest, NextResponse } from 'next/server';
import { createRemoteJWKSet, jwtVerify } from 'jose';
import { encode } from 'next-auth/jwt';
import { Prisma, UserModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { sendEventImmediate } from '@/lib/event-producer';
import { appleNonceMatches, exchangeAppleAuthorizationCode, getAppleAudiences } from '@/lib/apple-auth';
import { AUTH_METHOD, DEVICE_TYPE, EVENTS, PLATFORM } from '@/lib/analytics-events';

export const dynamic = 'force-dynamic';

const APPLE_ISSUER = 'https://appleid.apple.com';

const appleJwks = createRemoteJWKSet(new URL('https://appleid.apple.com/auth/keys'));

const userSelect = {
  id: true,
  email: true,
  name: true,
  image: true,
  moderationStatus: true,
  suspendedUntil: true,
} satisfies Prisma.UserSelect;

function sessionSalt() {
  return process.env.NODE_ENV === 'production' ? '__Secure-authjs.session-token' : 'authjs.session-token';
}

function str(value: unknown): string | null {
  return typeof value === 'string' && value.trim() ? value.trim() : null;
}

export async function POST(req: NextRequest) {
  let body: Record<string, unknown> | null = null;
  try {
    const parsed = await req.json();
    if (parsed && typeof parsed === 'object') body = parsed as Record<string, unknown>;
  } catch {
    // fall through to the missing-token response
  }

  const identityToken = str(body?.identityToken) ?? str(body?.idToken);
  if (!identityToken) {
    return NextResponse.json({ error: 'identityToken is required' }, { status: 400 });
  }

  const nonce = str(body?.nonce);
  if (!nonce) {
    return NextResponse.json({ error: 'nonce is required' }, { status: 400 });
  }

  const audience = getAppleAudiences();
  if (audience.length === 0 || !process.env.AUTH_SECRET) {
    console.error('POST /api/auth/apple/mobile: APPLE_BUNDLE_ID / AUTH_SECRET not configured');
    return NextResponse.json({ error: 'Apple auth is not configured' }, { status: 500 });
  }

  let payload: {
    sub?: string;
    email?: string;
    email_verified?: boolean | string;
    nonce?: string;
  };
  try {
    const verified = await jwtVerify(identityToken, appleJwks, { issuer: APPLE_ISSUER, audience });
    payload = verified.payload;
  } catch (err) {
    console.error('POST /api/auth/apple/mobile: identity token verification failed', err);
    return NextResponse.json({ error: 'Invalid Apple identity token' }, { status: 401 });
  }

  if (!appleNonceMatches(nonce, payload.nonce)) {
    console.error('POST /api/auth/apple/mobile: nonce mismatch');
    return NextResponse.json({ error: 'Invalid Apple identity token' }, { status: 401 });
  }

  // The verified `sub` is the only trusted Apple identifier; body.appleUserId is ignored.
  const appleSub = payload.sub;
  if (!appleSub) {
    return NextResponse.json({ error: 'Invalid Apple identity token' }, { status: 401 });
  }

  const tokenEmail = str(payload.email)?.toLowerCase() ?? null;
  const tokenEmailVerified = payload.email_verified === true || payload.email_verified === 'true';

  const fullName = (body?.fullName ?? {}) as { firstName?: unknown; lastName?: unknown };
  const firstName = str(body?.firstName) ?? str(fullName.firstName);
  const lastName = str(body?.lastName) ?? str(fullName.lastName);
  const name = [firstName, lastName].filter(Boolean).join(' ') || null;

  // 1. Existing Apple account by verified sub.
  const existingAccount = await prisma.account.findUnique({
    where: { provider_providerAccountId: { provider: 'apple', providerAccountId: appleSub } },
    select: { id: true, user: { select: userSelect } },
  });

  let user = existingAccount?.user ?? null;
  let isNewUser = false;
  const needsAccountLink = !existingAccount;

  // 2. Fall back to a user with the same verified email (only the token's email, never the body's).
  if (!user && tokenEmail && tokenEmailVerified) {
    user = await prisma.user.findUnique({ where: { email: tokenEmail }, select: userSelect });
  }

  // Block before creating or linking anything for a sanctioned user.
  if (user) {
    if (user.moderationStatus === UserModerationStatus.BANNED) {
      return NextResponse.json({ error: 'Account is banned' }, { status: 403 });
    }
    if (
      user.moderationStatus === UserModerationStatus.SUSPENDED &&
      // No end date means an open-ended suspension (lifted by an admin), not an expired one.
      (!user.suspendedUntil || new Date(user.suspendedUntil) > new Date())
    ) {
      return NextResponse.json(
        { error: 'Account is suspended', suspendedUntil: user.suspendedUntil },
        { status: 403 },
      );
    }
  }

  // Only exchanged when the client sent a code and the Apple key is configured; used to revoke on deletion.
  const authorizationCode = str(body?.authorizationCode);
  const refreshToken =
    needsAccountLink && authorizationCode ? await exchangeAppleAuthorizationCode(authorizationCode) : null;

  // 3. Create the user (Apple only sends the name once, so save it now) and link the Apple account
  // in one transaction so a failed link never leaves an orphan user behind.
  const email = tokenEmail ?? str(body?.email)?.toLowerCase() ?? null;
  const existingUser = user;
  try {
    user = await prisma.$transaction(async (tx) => {
      let target = existingUser;
      if (!target) {
        target = await tx.user.create({
          data: { email, name, emailVerified: tokenEmailVerified ? new Date() : null },
          select: userSelect,
        });
      } else if (!target.name && name) {
        target = await tx.user.update({ where: { id: target.id }, data: { name }, select: userSelect });
      }

      if (needsAccountLink) {
        await tx.account.create({
          data: {
            userId: target.id,
            type: 'oidc',
            provider: 'apple',
            providerAccountId: appleSub,
            id_token: identityToken,
            refresh_token: refreshToken,
          },
        });
      } else if (refreshToken) {
        await tx.account.update({
          where: { provider_providerAccountId: { provider: 'apple', providerAccountId: appleSub } },
          data: { refresh_token: refreshToken },
        });
      }
      return target;
    });
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === 'P2002') {
      // Unverified body email collided with an existing user, or the Apple account is already linked; never link on it.
      return NextResponse.json({ error: 'Apple account is already linked to another user' }, { status: 409 });
    }
    throw err;
  }

  if (!existingUser) {
    isNewUser = true;
    try {
      await sendEventImmediate({
        event_name: EVENTS.ACCOUNT_SIGNED_UP,
        user_id: user.id,
        session_id: `server-${user.id}`,
        device_type: DEVICE_TYPE.MOBILE,
        platform: PLATFORM.IOS,
        timestamp: new Date().toISOString(),
        properties: JSON.stringify({ signup_method: AUTH_METHOD.APPLE }),
      });
    } catch (err) {
      console.error('[Analytics] Failed to track AccountSignedUp (Apple mobile):', err);
    }
  }

  const expiresAt = new Date(Date.now() + 24 * 60 * 60 * 1000);

  const token = await encode({
    token: {
      sub: user.id,
      email: user.email,
      name: user.name,
      picture: user.image,
      moderationStatus: user.moderationStatus,
      suspendedUntil: user.suspendedUntil,
      // Lets an admin session revoke sign this token out (sanctionCache.ts).
      loginAt: Date.now(),
    },
    secret: process.env.AUTH_SECRET,
    salt: sessionSalt(),
    maxAge: 24 * 60 * 60,
  });

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isNewUser,
    },
    session: {
      token,
      expiresAt: expiresAt.toISOString(),
    },
  });
}
