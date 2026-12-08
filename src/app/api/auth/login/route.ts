import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { verifyPassword } from '@/lib/auth/passwordHash';
import { issueAccessToken, issueRefreshToken } from '@/lib/auth/mobileTokens';
import { UserModerationStatus } from '@prisma/client';

export async function POST(req: NextRequest) {
  let body: unknown;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { email, password } = body as { email?: string; password?: string };

  if (!email || !password) {
    return NextResponse.json({ error: 'Email and password are required' }, { status: 400 });
  }

  const user = await prisma.user.findUnique({
    where: { email },
    select: {
      id: true,
      email: true,
      name: true,
      password: true,
      image: true,
      moderationStatus: true,
      suspendedUntil: true,
    },
  });

  if (!user || !user.password) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  const passwordMatch = await verifyPassword(password, user.password);
  if (!passwordMatch) {
    return NextResponse.json({ error: 'Invalid email or password' }, { status: 401 });
  }

  if (user.moderationStatus === UserModerationStatus.BANNED) {
    return NextResponse.json({ error: 'Account is banned' }, { status: 403 });
  }

  if (
    user.moderationStatus === UserModerationStatus.SUSPENDED &&
    // No end date means an open-ended suspension (lifted by an admin), not an expired one.
    (!user.suspendedUntil || new Date(user.suspendedUntil) > new Date())
  ) {
    return NextResponse.json({ error: 'Account is suspended', suspendedUntil: user.suspendedUntil }, { status: 403 });
  }

  const [session, refresh] = await Promise.all([issueAccessToken(user), issueRefreshToken(user.id)]);

  return NextResponse.json({
    user: {
      id: user.id,
      email: user.email,
      name: user.name,
    },
    session: {
      token: session.token,
      expiresAt: session.expiresAt.toISOString(),
    },
    refreshToken: refresh.token,
    refreshTokenExpiresAt: refresh.expiresAt.toISOString(),
  });
}
