import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET() {
  try {
    const [user] = await getServerUser();
    if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

    const request = await prisma.channelRequest.findFirst({
      where: { userId: user.id },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        status: true,
        name: true,
        handle: true,
        createdAt: true,
        rejectionReason: true,
      },
    });

    return NextResponse.json({ request: request ?? null });
  } catch (error) {
    console.error('Error fetching channel request:', error);
    return NextResponse.json({ error: 'Failed to fetch request' }, { status: 500 });
  }
}
