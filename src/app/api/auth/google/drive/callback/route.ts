import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { encrypt } from '@/lib/crypto/tokenCrypto';
import { DRIVE_IMPORT_PATH, DRIVE_SCOPE, DRIVE_STATE_COOKIE, driveOAuthClient } from '@/lib/gauth/driveConsent';

export const dynamic = 'force-dynamic';

/** Google redirects here after the Drive consent screen; stores the refresh token for Drive import. */
export async function GET(req: NextRequest) {
  const back = (status: string) => {
    const res = NextResponse.redirect(new URL(`${DRIVE_IMPORT_PATH}?drive=${status}`, req.nextUrl.origin));
    res.cookies.delete({ name: DRIVE_STATE_COOKIE, path: '/api/auth/google/drive' });
    return res;
  };

  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.redirect(new URL('/login', req.nextUrl.origin));

  const code = req.nextUrl.searchParams.get('code');
  const state = req.nextUrl.searchParams.get('state');
  const expectedState = req.cookies.get(DRIVE_STATE_COOKIE)?.value;

  // The user closed or denied the consent screen.
  if (req.nextUrl.searchParams.get('error')) return back('denied');
  if (!code || !state || !expectedState || state !== expectedState) return back('error');

  try {
    const { tokens } = await driveOAuthClient(req).getToken(code);
    // The user can untick the Drive checkbox on the consent screen.
    if (!tokens.refresh_token || !tokens.scope?.split(' ').includes(DRIVE_SCOPE)) return back('denied');

    await prisma.user.update({
      where: { id: user.id },
      data: {
        googleRefreshToken: encrypt(tokens.refresh_token),
        googleScopes: tokens.scope,
        googleTokenUpdatedAt: new Date(),
      },
    });
    return back('connected');
  } catch (error) {
    console.error('[google drive callback]', error);
    return back('error');
  }
}
