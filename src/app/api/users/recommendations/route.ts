import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { getBlockedPeerIds, visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

/**
 * Profile Recommendation API - Category-Based
 *
 * Returns creators (users who own channels) grouped by their channel's category.
 * For authenticated users, prioritizes categories from their subscriptions
 * and excludes users they already follow or whose channels they subscribe to.
 * For guest users, shows creators across all popular categories.
 */
export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limitPerCategory = parseInt(searchParams.get('limit') || '10');
    const requestedCategories = searchParams.get('categories')?.split(',');

    let categoriesToFetch: string[] = [];
    let followedUserIds: string[] = [];
    let subscribedChannelOwnerIds: string[] = [];
    const blockedPeerIds = userId ? await getBlockedPeerIds(userId) : [];
    const genderVisibleUsers = await genderVisibilityWhere(userId);

    if (userId) {
      // Get users the current user already follows (to exclude)
      const follows = await prisma.follow.findMany({
        where: { followerId: userId },
        select: { followingId: true },
      });
      followedUserIds = follows.map((f) => f.followingId);

      // Get channel owners the user is subscribed to (to also exclude)
      const subscriptions = await prisma.subscription.findMany({
        where: { userId },
        include: {
          channel: {
            select: { ownerId: true, category: true },
          },
        },
      });

      subscribedChannelOwnerIds = subscriptions.map((s) => s.channel.ownerId);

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

        // Add discovery categories the user hasn't engaged with yet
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
      // Guest user - show creators across popular categories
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

    // IDs to exclude: users already followed + owners of subscribed channels + self
    const excludedUserIds = [...new Set([...followedUserIds, ...subscribedChannelOwnerIds, ...blockedPeerIds])];
    if (userId) excludedUserIds.push(userId);

    // Fetch creators per category (users who own channels in that category)
    const recommendations = await Promise.all(
      categoriesToFetch.map(async (category) => {
        const channels = await prisma.channel.findMany({
          where: {
            moderationStatus: ModerationStatus.ACTIVE,
            category: category as any,
            terminatedAt: null,
            ownerId: excludedUserIds.length > 0 ? { notIn: excludedUserIds } : undefined,
            owner: { AND: [visibleUserWhere(userId), genderVisibleUsers] },
          },
          select: {
            category: true,
            _count: {
              select: {
                subscribers: true,
                videos: true,
              },
            },
            owner: {
              select: {
                id: true,
                name: true,
                username: true,
                profilePhoto: true,
                coverPhoto: true,
                bio: true,
                createdAt: true,
                moderationStatus: true,
                following: userId
                  ? {
                      where: { followingId: userId },
                      select: { id: true },
                    }
                  : false,
                _count: {
                  select: {
                    followers: true,
                    following: true,
                    post: true,
                  },
                },
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: limitPerCategory,
        });

        // Filter out suspended/banned creators and format
        const formattedProfiles = channels
          .filter((ch) => ch.owner.moderationStatus === 'ACTIVE')
          .map((ch) => ({
            id: ch.owner.id,
            name: ch.owner.name,
            username: ch.owner.username,
            profilePhoto: ch.owner.profilePhoto,
            coverPhoto: ch.owner.coverPhoto,
            bio: ch.owner.bio,
            createdAt: ch.owner.createdAt,
            isFollowedByMe: userId ? ch.owner.following.length > 0 : false,
            stats: {
              followers: ch.owner._count.followers,
              following: ch.owner._count.following,
              posts: ch.owner._count.post,
              channelSubscribers: ch._count.subscribers,
              channelVideos: ch._count.videos,
            },
            channelCategory: ch.category,
          }));

        return {
          category,
          profileCount: formattedProfiles.length,
          profiles: formattedProfiles,
        };
      }),
    );

    // Filter out categories with no profiles
    const nonEmptyRecommendations = recommendations.filter((r) => r.profileCount > 0);

    return NextResponse.json({
      recommendations: nonEmptyRecommendations,
      meta: {
        totalCategories: nonEmptyRecommendations.length,
        isAuthenticated: !!userId,
        limitPerCategory,
      },
    });
  } catch (error) {
    console.error('Error fetching profile recommendations:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to fetch profile recommendations',
        recommendations: [],
      },
      { status: 500 },
    );
  }
}
