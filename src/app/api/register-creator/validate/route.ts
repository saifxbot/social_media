import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const { searchParams } = new URL(req.url);
    const token = searchParams.get('token');

    if (!token) {
      return NextResponse.json({ error: 'Token is required' }, { status: 400 });
    }

    const invite = await prisma.inviteToken.findUnique({
      where: { token },
    });

    if (!invite) {
      return NextResponse.json({ valid: false, error: 'Invalid invitation token' }, { status: 404 });
    }

    if (invite.isUsed) {
      return NextResponse.json({ valid: false, error: 'Link Expired or Already Used' }, { status: 400 });
    }

    if (new Date(invite.expiryDate) < new Date()) {
      return NextResponse.json({ valid: false, error: 'Link Expired or Already Used' }, { status: 400 });
    }

    return NextResponse.json({ valid: true });
  } catch (error) {
    console.error('Error validating token:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
