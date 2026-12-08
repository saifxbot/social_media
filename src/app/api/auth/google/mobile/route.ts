import { NextRequest, NextResponse } from 'next/server';
import { OAuth2Client } from 'google-auth-library';
import { issueAccessToken, issueRefreshToken } from '@/lib/auth/mobileTokens';
import { UserModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { sendEventImmediate } from '@/lib/event-producer';
import { AUTH_METHOD, DEVICE_TYPE, EVENTS, PLATFORM } from '@/lib/analytics-events';

export const dynamic = 'force-dynamic';

const googleClient = new OAuth2Client();

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const idToken = (body as { idToken?: unknown })?.idToken;
  if (typeof idToken !== 'string' || !idToken.trim()) {
    return NextResponse.json({ error: 'idToken is required' }, { status: 400 });
  }

  // Accept Web + Android OAuth client IDs — ID token `aud` depends on how the app requests it
  const audience = [
    process.env.AUTH_GOOGLE_ID,
    process.env.AUTH_GOOGLE_ANDROID_ID,
  ].filter((id): id is string => Boolean(id?.trim()));

  if (audience.length === 0) {
    console.error('POST /api/auth/google/mobile: AUTH_GOOGLE_ID / AUTH_GOOGLE_ANDROID_ID not configured');
    return NextResponse.json({ error: 'Google auth is not configured' }, { status: 500 });
  }

  let payload: {
    email?: string | null;
    email_verified?: boolean | string;
    name?: string | null;
    picture?: string | null;
    sub?: string;
  };

  try {
    const ticket = await googleClient.verifyIdToken({
      idToken,
      audience,
    });
    const verified = ticket.getPayload();
    if (!verified) {
      return NextResponse.json({ error: 'Invalid Google ID token' }, { status: 401 });
    }
    payload = verified;
  } catch (err) {
    console.error('POST /api/auth/google/mobile: ID token verification failed', err);
    return NextResponse.json({ error: 'Invalid Google ID token' }, { status: 401 });
  }

  const email = payload.email?.trim();
  if (!email) {
    return NextResponse.json({ error: 'Google account email is required' }, { status: 401 });
  }

  const emailVerified =
    payload.email_verified === true || payload.email_verified === 'true' ? new Date() : null;
  const name = payload.name?.trim() || null;
  const picture = payload.picture || null;
  const googleSub = payload.sub;

  let isNewUser = false;
  let user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      image: true,
      moderationStatus: true,
      suspendedUntil: true,
      googleAccountId: true,
    },
  });

  if (!user) {
    isNewUser = true;
    user = await prisma.user.create({
      data: {
        email,
        name,
        image: picture,
        emailVerified,
        googleAccountId: googleSub ?? null,
        // Google-only account — no password, same as web OAuth signup
      },
      select: {
        id: true,
        email: true,
        name: true,
        image: true,
        moderationStatus: true,
        suspendedUntil: true,
        googleAccountId: true,
      },
    });

    try {
      await sendEventImmediate({
        event_name: EVENTS.ACCOUNT_SIGNED_UP,
        user_id: user.id,
        session_id: `server-${user.id}`,
        device_type: DEVICE_TYPE.MOBILE,
        platform: PLATFORM.ANDROID,
        timestamp: new Date().toISOString(),
        properties: JSON.stringify({ signup_method: AUTH_METHOD.GOOGLE }),
      });
    } catch (err) {
      console.error('[Analytics] Failed to track AccountSignedUp (Google mobile):', err);
    }
  } else if (googleSub && !user.googleAccountId) {
    await prisma.user.update({
      where: { id: user.id },
      data: { googleAccountId: googleSub },
    });
  }

  // Link Auth.js Account so web Google sign-in can resolve the same user
  if (googleSub) {
    const existingAccount = await prisma.account.findUnique({
      where: {
        provider_providerAccountId: {
          provider: 'google',
          providerAccountId: googleSub,
        },
      },
      select: { id: true, userId: true },
    });

    if (!existingAccount) {
      await prisma.account.create({
        data: {
          userId: user.id,
          type: 'oidc',
          provider: 'google',
          providerAccountId: googleSub,
          id_token: idToken,
        },
      });
    } else if (existingAccount.userId !== user.id) {
      return NextResponse.json(
        { error: 'Google account is already linked to another user' },
        { status: 409 },
      );
    }
  }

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

  const [session, refresh] = await Promise.all([issueAccessToken(user), issueRefreshToken(user.id)]);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
      isNewUser,
    },
    session: {
      token: session.token,
      expiresAt: session.expiresAt.toISOString(),
    },
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
  });
}
