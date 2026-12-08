import crypto from 'crypto';
import { NextRequest, NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { DRIVE_SCOPE, DRIVE_STATE_COOKIE, driveOAuthClient } from '@/lib/gauth/driveConsent';

export const dynamic = 'force-dynamic';

/** Sends a signed-in user to Google's consent screen to grant Drive read access. */
export async function GET(req: NextRequest) {
  const [user] = await getServerUser();
  if (!user?.id) {
    return NextResponse.redirect(new URL('/login', req.nextUrl.origin));
  }

  const state = crypto.randomBytes(24).toString('hex');
  const url = driveOAuthClient(req).generateAuthUrl({
    access_type: 'offline',
    // A refresh token is only issued on a consent screen, so always show it here.
    prompt: 'consent',
    include_granted_scopes: true,
    scope: [DRIVE_SCOPE],
    login_hint: user.email ?? undefined,
    state,
  });

  const res = NextResponse.redirect(url);
  res.cookies.set(DRIVE_STATE_COOKIE, state, {
    httpOnly: true,
    sameSite: 'lax',
    secure: process.env.NODE_ENV === 'production',
    maxAge: 600,
    path: '/api/auth/google/drive',
  });
  return res;
}
