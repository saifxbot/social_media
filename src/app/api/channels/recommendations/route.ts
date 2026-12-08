import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';

/**
 * Channel Recommendation API - Category-Based
 *
 * Returns latest channels grouped by category.
 * For authenticated users, prioritizes categories from their subscriptions
 * and excludes channels they are already subscribed to.
 * For guest users, shows all categories with latest channels.
 */
export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limitPerCategory = parseInt(searchParams.get('limit') || '10');
    const requestedCategories = searchParams.get('categories')?.split(',');

    let categoriesToFetch: string[] = [];
    let subscribedChannelIds: number[] = [];

    if (userId) {
      // Get channels the user is already subscribed to (to exclude)
      const subscriptions = await prisma.subscription.findMany({
        where: { userId },
        include: {
          channel: {
            select: { id: true, category: true },
          },
        },
      });

      subscribedChannelIds = subscriptions.map((s) => s.channelId);

      // Count subscriptions per category to prioritize
      const categoryCount = new Map<string, number>();
      subscriptions.forEach((sub) => {
        const category = sub.channel.category;
        categoryCount.set(category, (categoryCount.get(category) || 0) + 1);
      });

      // Sort categories by subscription count (most subscribed first)
      const sortedCategories = Array.from(categoryCount.entries())
        .sort((a, b) => b[1] - a[1])
        .map(([category]) => category);

      if (sortedCategories.length > 0) {
        categoriesToFetch = sortedCategories.slice(0, 5);

        // Add discovery categories the user hasn't subscribed to yet
        const allCategories = [
          'EDUCATION',
          'ENTERTAINMENT',
          'MUSIC',
          'TECH',
          'LIFESTYLE',
          'GAMING',
          'NEWS',
          'SPORTS',
          'SCIENCE',
          'COOKING',
        ];
        const additionalCategories = allCategories.filter((cat) => !categoriesToFetch.includes(cat)).slice(0, 3);

        categoriesToFetch.push(...additionalCategories);
      } else {
        // User has no subscriptions, show popular categories
        categoriesToFetch = ['EDUCATION', 'ENTERTAINMENT', 'MUSIC', 'TECH', 'LIFESTYLE', 'GAMING', 'NEWS', 'SPORTS'];
      }
    } else {
      // Guest user - show all popular categories
      categoriesToFetch = [
        'EDUCATION',
        'ENTERTAINMENT',
        'MUSIC',
        'TECH',
        'LIFESTYLE',
        'GAMING',
        'NEWS',
        'SPORTS',
        'SCIENCE',
        'COOKING',
      ];
    }

    // If specific categories requested, filter to those
    if (requestedCategories && requestedCategories.length > 0) {
      categoriesToFetch = categoriesToFetch.filter((cat) => requestedCategories.includes(cat));
    }

    // Fetch channels for each category
    const recommendations = await Promise.all(
      categoriesToFetch.map(async (category) => {
        const channels = await prisma.channel.findMany({
          where: {
            moderationStatus: ModerationStatus.ACTIVE,
            category: category as any,
            terminatedAt: null,
            owner: visibleUserWhere(userId),
            id: subscribedChannelIds.length > 0 ? { notIn: subscribedChannelIds } : undefined,
          },
          select: {
            id: true,
            name: true,
            handle: true,
            about: true,
            avatar: true,
            banner: true,
            category: true,
            createdAt: true,
            owner: {
              select: {
                id: true,
                name: true,
                username: true,
                profilePhoto: true,
              },
            },
            _count: {
              select: {
                subscribers: true,
                videos: true,
              },
            },
            subscribers: userId
              ? {
                  where: { userId },
                  select: { id: true },
                }
              : false,
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: limitPerCategory,
        });

        const formattedChannels = channels.map((channel) => ({
          id: channel.id,
          name: channel.name,
          handle: channel.handle,
          about: channel.about,
          avatar: channel.avatar,
          banner: channel.banner,
          category: channel.category,
          createdAt: channel.createdAt,
          owner: channel.owner,
          subscriberCount: channel._count.subscribers,
          videoCount: channel._count.videos,
          isSubscribedByMe: userId ? channel.subscribers.length > 0 : false,
        }));

        return {
          category,
          channelCount: formattedChannels.length,
          channels: formattedChannels,
        };
      }),
    );

    // Filter out categories with no channels
    const nonEmptyRecommendations = recommendations.filter((r) => r.channelCount > 0);

    return NextResponse.json({
      recommendations: nonEmptyRecommendations,
      meta: {
        totalCategories: nonEmptyRecommendations.length,
        isAuthenticated: !!userId,
        limitPerCategory,
      },
    });
  } catch (error) {
    console.error('Error fetching channel recommendations:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to fetch channel recommendations',
        recommendations: [],
      },
      { status: 500 },
    );
  }
}
