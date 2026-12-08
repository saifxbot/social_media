import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';

export const dynamic = 'force-dynamic';

// Uploads newer than this count as "new" on the subscribed-channels strip.
const NEW_VIDEO_WINDOW_MS = 7 * 24 * 60 * 60 * 1000;

/**
 * My Subscribed Channels API
 *
 * Returns the signed-in user's subscribed channels with how many videos each
 * uploaded recently. Channels with new uploads come first, then by latest upload.
 */
export async function GET() {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized', channels: [] }, { status: 401 });
    }

    const since = new Date(Date.now() - NEW_VIDEO_WINDOW_MS);
    const publicVideoWhere = {
      status: 'READY' as const,
      visibility: 'PUBLIC' as const,
      moderationStatus: ModerationStatus.ACTIVE,
    };

    const subscriptions = await prisma.subscription.findMany({
      where: {
        userId,
        channel: {
          moderationStatus: ModerationStatus.ACTIVE,
          terminatedAt: null,
          owner: { deletedAt: null, ...visibleUserWhere(userId) },
        },
      },
      select: {
        createdAt: true,
        channel: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
            category: true,
            _count: { select: { videos: { where: { ...publicVideoWhere, createdAt: { gte: since } } } } },
            videos: {
              where: publicVideoWhere,
              select: { createdAt: true },
              orderBy: { createdAt: 'desc' },
              take: 1,
            },
          },
        },
      },
    });

    const channels = subscriptions
      .map(({ channel, createdAt }) => ({
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        avatar: channel.avatar,
        category: channel.category,
        newVideoCount: channel._count.videos,
        latestUploadAt: channel.videos[0]?.createdAt ?? null,
        subscribedAt: createdAt,
      }))
      .sort(
        (a, b) =>
          b.newVideoCount - a.newVideoCount ||
          (b.latestUploadAt?.getTime() ?? 0) - (a.latestUploadAt?.getTime() ?? 0) ||
          b.subscribedAt.getTime() - a.subscribedAt.getTime(),
      )
      .map(({ subscribedAt: _subscribedAt, ...channel }) => channel);

    return NextResponse.json({ channels });
  } catch (error) {
    console.error('Error fetching subscribed channels:', error);
    return NextResponse.json({ error: 'Failed to fetch subscribed channels', channels: [] }, { status: 500 });
  }
}
