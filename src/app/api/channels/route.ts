import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { materializeOrphanedApprovedChannels } from '@/lib/channel/ensureChannelFromRequest';
import { normalizeChannelCategory } from '@/lib/channel/normalizeChannelCategory';

// Prevent static prerendering - this route requires request.url
export const dynamic = 'force-dynamic';

export async function GET(request: NextRequest) {
  try {
    const userId = await getUserId(request);

    await materializeOrphanedApprovedChannels();

    const { searchParams } = new URL(request.url);
    const page = parseInt(searchParams.get('page') || '1');
    const limit = parseInt(searchParams.get('limit') || '12');
    const skip = (page - 1) * limit;
    const query = searchParams.get('query') || '';
    const searchType = searchParams.get('searchType') || 'all';
    const category = searchParams.get('category') || '';
    const sort = searchParams.get('sort');

    // Build search filter based on search type and category
    let whereClause: any = {};

    // Add category filter. Discover labels (e.g. LEARN, SOCIAL) map to the same
    // channel category they are saved under when a channel is created.
    if (category && category !== 'ALL') {
      whereClause.category = normalizeChannelCategory(category);
    }

    // Discover lists only channels the viewer hasn't subscribed to (those live under Subscribed Channels).
    if (userId && searchParams.get('excludeSubscribed') === 'true') {
      whereClause.subscribers = { none: { userId } };
    }

    if (query) {
      switch (searchType) {
        case 'name':
          whereClause.name = {
            contains: query,
            mode: 'insensitive' as const,
          };
          break;
        case 'description':
          whereClause.about = {
            contains: query,
            mode: 'insensitive' as const,
          };
          break;
        case 'handle':
          whereClause.handle = {
            contains: query,
            mode: 'insensitive' as const,
          };
          break;
        case 'all':
        default:
          whereClause.OR = [
            {
              name: {
                contains: query,
                mode: 'insensitive' as const,
              },
            },
            {
              about: {
                contains: query,
                mode: 'insensitive' as const,
              },
            },
            {
              handle: {
                contains: query,
                mode: 'insensitive' as const,
              },
            },
          ];
          break;
      }
    }

    const ownerFilter = {
      deletedAt: null,
      ...visibleUserWhere(userId ?? undefined),
    };

    const channels = await prisma.channel.findMany({
      where: {
        ...whereClause,
        moderationStatus: ModerationStatus.ACTIVE,
        terminatedAt: null,
        owner: ownerFilter,
      },
      include: {
        owner: {
          select: {
            id: true,
            name: true,
            username: true,
            image: true,
          },
        },
        _count: {
          select: {
            subscribers: true,
            videos: true,
          },
        },
        ...(userId
          ? {
              subscribers: {
                where: { userId },
                select: { userId: true },
              },
            }
          : {}),
      },
      orderBy:
        sort === 'popular'
          ? [{ subscribers: { _count: 'desc' } }, { videos: { _count: 'desc' } }, { id: 'asc' }]
          : [{ createdAt: 'desc' }, { subscribers: { _count: 'desc' } }],
      skip,
      take: limit,
    });

    const total = await prisma.channel.count({
      where: {
        ...whereClause,
        moderationStatus: ModerationStatus.ACTIVE,
        terminatedAt: null,
        owner: ownerFilter,
      },
    });

    return NextResponse.json({
      channels: channels.map((channel) => ({
        id: channel.id,
        name: channel.name,
        handle: channel.handle,
        about: channel.about,
        category: channel.category,
        avatar: channel.avatar,
        banner: channel.banner,
        owner: channel.owner,
        subscriberCount: channel._count.subscribers,
        videoCount: channel._count.videos,
        isSubscribedByMe: userId ? (channel as any).subscribers?.length > 0 : false,
        createdAt: channel.createdAt,
      })),
      pagination: {
        page,
        limit,
        total,
        totalPages: Math.ceil(total / limit),
      },
    });
  } catch (error) {
    console.error('Error fetching channels:', error);
    return NextResponse.json({ error: 'Failed to fetch channels' }, { status: 500 });
  }
}
