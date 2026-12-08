import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { canViewUserSubscriptions } from '@/lib/subscription-visibility';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const userId = await getUserId(req);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const username = req.nextUrl.searchParams.get('username');
    let subscriptionOwnerId = userId;

    if (username) {
      const subscriptionOwner = await prisma.user.findUnique({
        where: { username },
        select: { id: true },
      });
      if (!subscriptionOwner) {
        return NextResponse.json({ error: 'Subscriptions not found' }, { status: 404 });
      }

      const canView = await canViewUserSubscriptions({
        viewerId: userId,
        ownerId: subscriptionOwner.id,
      });
      if (!canView) {
        return NextResponse.json({ error: 'Subscriptions not found' }, { status: 404 });
      }

      subscriptionOwnerId = subscriptionOwner.id;
    }

    const subscriptions = await prisma.subscription.findMany({
      where: {
        userId: subscriptionOwnerId,
      },
      include: {
        channel: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
          },
        },
      },
      orderBy: {
        createdAt: 'desc',
      },
    });

    const channels = subscriptions.map((sub) => ({
      id: sub.channel.id,
      name: sub.channel.name,
      handle: sub.channel.handle,
      avatar: fileNameToUrl(sub.channel.avatar),
    }));
    return NextResponse.json(channels);
  } catch (error) {
    console.error('Error fetching subscriptions:', error);
    return NextResponse.json({ error: 'Failed to fetch subscriptions' }, { status: 500 });
  }
}
