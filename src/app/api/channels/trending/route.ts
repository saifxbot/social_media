import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';

export const dynamic = 'force-dynamic';

// Same trending window as /api/videos?filter=trending: the latest videos, kept only if liked.
const TRENDING_WINDOW = 100;

/**
 * Trending Channels API
 *
 * Ranks channels by how many of the platform's trending videos they own,
 * breaking ties by the total likes on those videos.
 */
export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '10', 10) || 10, 50);

    const videos = await prisma.video.findMany({
      where: {
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: ModerationStatus.ACTIVE,
        uploader: visibleUserWhere(userId),
        OR: [
          { channelId: null },
          { channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) } },
        ],
      },
      select: {
        channelId: true,
        postId: true,
        stats: { select: { likes: true } },
        post: { select: { _count: { select: { postLikes: true } } } },
        _count: { select: { likes: true } },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      take: TRENDING_WINDOW,
    });

    // Likes are counted the same way /api/videos counts them.
    const channelScores = new Map<number, { trendingVideoCount: number; trendingLikes: number }>();
    for (const video of videos) {
      if (video.channelId === null) continue;
      const likes =
        video.postId !== null ? video.post?._count.postLikes ?? 0 : video.stats?.likes ?? video._count.likes ?? 0;
      if (likes <= 0) continue;
      const score = channelScores.get(video.channelId) ?? { trendingVideoCount: 0, trendingLikes: 0 };
      score.trendingVideoCount += 1;
      score.trendingLikes += likes;
      channelScores.set(video.channelId, score);
    }

    const rankedIds = Array.from(channelScores.entries())
      .sort((a, b) => b[1].trendingVideoCount - a[1].trendingVideoCount || b[1].trendingLikes - a[1].trendingLikes)
      .slice(0, limit)
      .map(([id]) => id);

    if (rankedIds.length === 0) {
      return NextResponse.json({ channels: [] });
    }

    const channels = await prisma.channel.findMany({
      where: {
        id: { in: rankedIds },
        moderationStatus: ModerationStatus.ACTIVE,
        terminatedAt: null,
        owner: { deletedAt: null, ...visibleUserWhere(userId) },
      },
      select: {
        id: true,
        name: true,
        handle: true,
        avatar: true,
        banner: true,
        category: true,
        ownerId: true,
        _count: { select: { subscribers: true } },
        subscribers: userId ? { where: { userId }, select: { id: true } } : false,
      },
    });
    const channelById = new Map(channels.map((c) => [c.id, c]));

    const ranked = rankedIds
      .map((id) => channelById.get(id))
      .filter((c): c is NonNullable<typeof c> => !!c)
      .map((channel, index) => ({
        rank: index + 1,
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        avatar: channel.avatar,
        banner: channel.banner,
        category: channel.category,
        subscriberCount: channel._count.subscribers,
        trendingVideoCount: channelScores.get(channel.id)!.trendingVideoCount,
        isSubscribedByMe: userId ? (channel.subscribers as { id: number }[]).length > 0 : false,
        isOwnChannel: userId ? channel.ownerId === userId : false,
      }));

    return NextResponse.json({ channels: ranked });
  } catch (error) {
    console.error('Error fetching trending channels:', error);
    return NextResponse.json({ error: 'Failed to fetch trending channels', channels: [] }, { status: 500 });
  }
}
