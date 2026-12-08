import { NextRequest, NextResponse } from 'next/server';
import { ChannelCategory, type Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';

export const dynamic = 'force-dynamic';

const DEFAULT_PER_CATEGORY = 10;

/**
 * Discover Channels, grouped by category: for every category that has channels, the most popular
 * ones the viewer hasn't subscribed to, plus the category's total so the UI can offer "Show more".
 * Further pages of a category come from `GET /api/channels?category=...&page=...`.
 */
export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);
    const { searchParams } = new URL(request.url);
    const perCategory = Math.min(parseInt(searchParams.get('limit') || '', 10) || DEFAULT_PER_CATEGORY, 30);

    const baseWhere: Prisma.ChannelWhereInput = {
      moderationStatus: ModerationStatus.ACTIVE,
      terminatedAt: null,
      owner: { deletedAt: null, ...visibleUserWhere(userId ?? undefined) },
      ...(userId ? { subscribers: { none: { userId } } } : {}),
    };

    const groups = await Promise.all(
      Object.values(ChannelCategory).map(async (category) => {
        const where: Prisma.ChannelWhereInput = { ...baseWhere, category };
        const [channels, total] = await Promise.all([
          prisma.channel.findMany({
            where,
            include: {
              owner: { select: { id: true, name: true, username: true, image: true } },
              _count: { select: { subscribers: true, videos: true } },
            },
            orderBy: [{ subscribers: { _count: 'desc' } }, { videos: { _count: 'desc' } }, { id: 'asc' }],
            take: perCategory,
          }),
          prisma.channel.count({ where }),
        ]);
        return { category, total, channels };
      }),
    );

    return NextResponse.json({
      categories: groups
        .filter((group) => group.total > 0)
        // Biggest categories first.
        .sort((a, b) => b.total - a.total)
        .map(({ category, total, channels }) => ({
          category,
          total,
          channels: channels.map((channel) => ({
            id: channel.id,
            name: channel.name,
            handle: channel.handle,
            category: channel.category,
            avatar: channel.avatar,
            banner: channel.banner,
            owner: channel.owner,
            subscriberCount: channel._count.subscribers,
            videoCount: channel._count.videos,
            isSubscribedByMe: false,
          })),
        })),
    });
  } catch (error) {
    console.error('Error fetching channels by category:', error);
    return NextResponse.json({ error: 'Failed to fetch channels', categories: [] }, { status: 500 });
  }
}
