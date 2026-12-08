import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { NextRequest, NextResponse } from 'next/server';
import { getGoogleAccessToken } from '@/lib/gauth';
import { decrypt } from '@/lib/crypto/tokenCrypto';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET(_: NextRequest) {
  try {
    const [user] = await getServerUser();

    if (!user?.id) {
      return NextResponse.json({ error: 'No user session' }, { status: 401 });
    }

    const dbUser = await prisma.user.findUnique({
      where: { id: user.id },
      select: { googleRefreshToken: true },
    });

    if (!dbUser?.googleRefreshToken) {
      return NextResponse.json({ error: 'Google refresh token not found' }, { status: 404 });
    }

    const refreshToken = decrypt(dbUser.googleRefreshToken);

    let accessToken: string;
    try {
      accessToken = await getGoogleAccessToken(refreshToken);
    } catch (error) {
      // Revoked or expired grant: the client sends the user back through the Drive consent screen.
      if (error instanceof Error && error.message === 'REAUTH_REQUIRED') {
        return NextResponse.json({ error: 'REAUTH_REQUIRED' }, { status: 401 });
      }
      throw error;
    }

    return NextResponse.json({ accessToken });
  } catch (error) {
    console.error('GET /google-token error:', error);

    return NextResponse.json({ error: 'Failed to get Google access token' }, { status: 500 });
  }
}
