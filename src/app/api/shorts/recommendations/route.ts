import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy } from '@/lib/moderation/videoPolicy';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { videoQualityLabel } from '@/lib/videoQuality';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

/**
 * Shorts Recommendation API - Category-Based
 *
 * Returns latest shorts (9:16 vertical videos) grouped by channel categories.
 * For authenticated users, prioritizes categories from their subscriptions.
 * For guest users, shows all categories with latest content.
 */
export async function GET(req: NextRequest) {
  try {
    if (!(await isFeatureEnabled(FeatureFlagKey.SHORT_VIDEOS_ENABLED))) {
      return NextResponse.json({ recommendations: [], meta: { totalCategories: 0, featureDisabled: true } });
    }

    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limitPerCategory = parseInt(searchParams.get('limit') || '10');
    const requestedCategories = searchParams.get('categories')?.split(',');

    let categoriesToFetch: string[] = [];
    let watchedVideoIds: number[] = [];

    if (userId) {
      // Get user's watched video IDs to exclude
      const watchHistory = await prisma.watchHistory.findMany({
        where: { userId },
        select: { videoId: true },
      });
      watchedVideoIds = watchHistory.map((w) => w.videoId);

      // Get categories from user's subscribed channels
      const subscriptions = await prisma.subscription.findMany({
        where: { userId },
        include: {
          channel: {
            select: { category: true },
          },
        },
      });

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

        // Add a few other popular categories for discovery
        const allCategories = [
          'ENTERTAINMENT',
          'LIFESTYLE',
          'COMEDY',
          'MUSIC',
          'GAMING',
          'FITNESS',
          'COOKING',
          'FASHION',
          'ART',
          'SPORTS',
        ];
        const additionalCategories = allCategories.filter((cat) => !categoriesToFetch.includes(cat)).slice(0, 3);

        categoriesToFetch.push(...additionalCategories);
      } else {
        // User has no subscriptions, show popular short-form categories
        categoriesToFetch = [
          'ENTERTAINMENT',
          'LIFESTYLE',
          'COMEDY',
          'MUSIC',
          'GAMING',
          'FITNESS',
          'COOKING',
          'FASHION',
        ];
      }
    } else {
      // Guest user - show popular short-form categories
      categoriesToFetch = [
        'ENTERTAINMENT',
        'LIFESTYLE',
        'COMEDY',
        'MUSIC',
        'GAMING',
        'FITNESS',
        'COOKING',
        'FASHION',
        'ART',
        'SPORTS',
      ];
    }

    // If specific categories requested, filter to those
    if (requestedCategories && requestedCategories.length > 0) {
      categoriesToFetch = categoriesToFetch.filter((cat) => requestedCategories.includes(cat));
    }

    // A viewer known to be under 18 isn't recommended age-restricted shorts at all.
    const viewerIsAdult = await isViewerAdult(userId);

    // Fetch shorts for each category
    const recommendations = await Promise.all(
      categoriesToFetch.map(async (category) => {
        const videos = await prisma.video.findMany({
          where: {
            status: 'READY',
            visibility: 'PUBLIC',
            moderationStatus: ModerationStatus.ACTIVE,
            // Only shorts (portrait/vertical videos)
            aspectRatio: '9:16',
            id: watchedVideoIds.length > 0 ? { notIn: watchedVideoIds } : undefined,
            uploader: visibleUserWhere(userId),
            ...(viewerIsAdult === false && { isAgeRestricted: false }),
            channel: {
              category: category as any,
              moderationStatus: ModerationStatus.ACTIVE,
              owner: visibleUserWhere(userId),
            },
          },
          select: {
            id: true,
            title: true,
            description: true,
            thumbnail: true,
            duration: true,
            createdAt: true,
            originalFile: true,
            aspectRatio: true,
            width: true,
            height: true,
            isAgeRestricted: true,
            isSensitive: true,

            transcodes: {
              select: {
                quality: true,
                filePath: true,
                status: true,
              },
              where: {
                status: 'READY',
              },
            },

            uploader: {
              select: {
                id: true,
                name: true,
                username: true,
                profilePhoto: true,
              },
            },

            channel: {
              select: {
                id: true,
                name: true,
                handle: true,
                avatar: true,
                category: true,
                _count: {
                  select: {
                    subscribers: true,
                  },
                },
                subscribers: userId
                  ? {
                      where: { userId },
                      select: { id: true },
                    }
                  : false,
              },
            },

            stats: {
              select: {
                views: true,
                comments: true,
              },
            },

            likes: userId
              ? {
                  where: { userId },
                  select: { id: true },
                }
              : false,

            _count: {
              select: {
                likes: true,
              },
            },
          },
          orderBy: {
            createdAt: 'desc',
          },
          take: limitPerCategory,
        });

        // Format videos
        const formattedVideos = videos.map((video) => {
          const transcode720 = video.transcodes.find((t) => t.quality === 'P720');
          const transcode480 = video.transcodes.find((t) => t.quality === 'P480');
          const bestTranscode = transcode720 || transcode480;

          const sources = video.transcodes
            .map((t) => ({
              label: videoQualityLabel(t.quality),
              src: fileNameToUrl(t.filePath) || '',
            }))
            .filter((s) => s.src);

          const filePath = bestTranscode?.filePath ?? video.originalFile ?? '';

          return {
            id: video.id,
            title: video.title,
            description: video.description,
            thumbnail: video.thumbnail,
            duration: video.duration,
            createdAt: video.createdAt,
            url: fileNameToUrl(filePath),
            sources,
            aspectRatio: video.aspectRatio,
            width: video.width,
            height: video.height,
            ...resolveVideoPolicy(video, viewerIsAdult),

            uploader: video.uploader,

            channel: video.channel
              ? {
                  id: video.channel.id,
                  name: video.channel.name,
                  handle: video.channel.handle,
                  avatar: video.channel.avatar,
                  category: video.channel.category,
                  subscriberCount: video.channel._count.subscribers,
                  isSubscribedByMe: userId ? video.channel.subscribers.length > 0 : false,
                }
              : null,

            stats: {
              views: video.stats?.views ?? 0,
              comments: video.stats?.comments ?? 0,
            },

            likedByMe: userId ? video.likes.length > 0 : false,
            videoLikes: video._count.likes || 0,
          };
        });

        return {
          category,
          videoCount: formattedVideos.length,
          videos: formattedVideos,
        };
      }),
    );

    // Filter out categories with no shorts
    const nonEmptyRecommendations = recommendations.filter((r) => r.videoCount > 0);

    return NextResponse.json({
      recommendations: nonEmptyRecommendations,
      meta: {
        totalCategories: nonEmptyRecommendations.length,
        isAuthenticated: !!userId,
        limitPerCategory,
      },
    });
  } catch (error) {
    console.error('Error fetching shorts recommendations:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Failed to fetch shorts recommendations',
        recommendations: [],
      },
      { status: 500 },
    );
  }
}
