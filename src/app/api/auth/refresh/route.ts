import { NextRequest, NextResponse } from 'next/server';
import { UserModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { isSessionRevoked } from '@/lib/moderation/sanctionCache';
import { hashRefreshToken, issueAccessToken, issueRefreshToken } from '@/lib/auth/mobileTokens';

export const dynamic = 'force-dynamic';

const unauthorized = () => NextResponse.json({ error: 'Invalid or expired refresh token' }, { status: 401 });

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const refreshToken = (body as { refreshToken?: unknown })?.refreshToken;
  if (typeof refreshToken !== 'string' || !refreshToken) {
    return NextResponse.json({ error: 'refreshToken is required' }, { status: 400 });
  }

  const hash = hashRefreshToken(refreshToken);
  const stored = await prisma.refreshToken.findUnique({ where: { token: hash } });
  if (!stored) return unauthorized();

  // A consumed token being replayed means it was likely stolen: sign out every device.
  if (stored.revokedAt) {
    await prisma.refreshToken.updateMany({
      where: { userId: stored.userId, revokedAt: null },
      data: { revokedAt: new Date() },
    });
    return unauthorized();
  }
  if (stored.expiresAt <= new Date()) return unauthorized();

  // Honour admin session revokes / bans issued after this login.
  if (await isSessionRevoked(stored.userId, stored.createdAt.getTime())) return unauthorized();

  const user = await prisma.user.findUnique({
    where: { id: stored.userId },
    select: { id: true, email: true, name: true, image: true, moderationStatus: true, suspendedUntil: true },
  });
  if (!user) return unauthorized();
  if (user.moderationStatus === UserModerationStatus.BANNED) {
    return NextResponse.json({ error: 'Account is banned' }, { status: 403 });
  }
  if (
    user.moderationStatus === UserModerationStatus.SUSPENDED &&
    (!user.suspendedUntil || new Date(user.suspendedUntil) > new Date())
  ) {
    return NextResponse.json({ error: 'Account is suspended', suspendedUntil: user.suspendedUntil }, { status: 403 });
  }

  // Single-use: the conditional update makes concurrent refreshes with one token race safely.
  const consumed = await prisma.refreshToken.updateMany({
    where: { id: stored.id, revokedAt: null },
    data: { revokedAt: new Date() },
  });
  if (consumed.count === 0) return unauthorized();

  const [session, refresh] = await Promise.all([
    issueAccessToken(user, stored.createdAt.getTime()),
    issueRefreshToken(user.id),
  ]);

  return NextResponse.json({
    session: { token: session.token, expiresAt: session.expiresAt.toISOString() },
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
  });
}
