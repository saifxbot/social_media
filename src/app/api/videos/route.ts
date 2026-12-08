import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { Prisma, PostType, type VideoCategory } from '@prisma/client';
import { FOR_YOU_CATEGORY, resolveVideoCategories } from '@/lib/discover/categoryFilter';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { isFeatureEnabled } from '@/lib/featureFlags';
import { FeatureFlagKey } from '@/lib/featureFlagKeys';
import { videoQualityLabel } from '@/lib/videoQuality';

// Reads request headers/URL — never prerender at build time
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const page = parseInt(searchParams.get('page') || '1', 10);
    const limit = parseInt(searchParams.get('limit') || '12', 10);
    const skip = (page - 1) * limit;
    const category = searchParams.get('category') || '';
    const filter = searchParams.get('filter') || '';
    const isTrending = filter === 'trending' || filter === 'subscribed_trending';
    const search = searchParams.get('search')?.trim() || '';
    const postType = searchParams.get('type')?.trim().toUpperCase() || '';

    // Filter by the type of the post that carries the video. This must stay a relation
    // filter: materializing the matching file names into an `IN (...)` list overflows
    // Postgres's bind-parameter limit once the library has tens of thousands of videos.
    const postTypeWhere: Prisma.VideoWhereInput = !['VIDEO', 'SHORT', 'PODCAST', 'LIVE'].includes(postType)
      ? {}
      : postType === 'SHORT'
      ? { OR: [{ post: { postType: PostType.SHORT } }, { aspectRatio: '9:16' }] }
      : postType === 'VIDEO'
      ? {
          OR: [
            { post: { postType: PostType.VIDEO } },
            // Imported videos may not have a Post. Keep landscape/unknown-ratio
            // library videos available in the full videos listing too.
            { postId: null, OR: [{ aspectRatio: { not: '9:16' } }, { aspectRatio: null }] },
          ],
        }
      : { post: { postType: postType as PostType } };

    // Short videos switched off by an admin: the Shorts listing is empty.
    if (postType === 'SHORT' && !(await isFeatureEnabled(FeatureFlagKey.SHORT_VIDEOS_ENABLED))) {
      return NextResponse.json({
        videos: [],
        pagination: { page, limit, hasMore: false },
      });
    }

    let channelIds: number[] = [];
    if (filter === 'subscribed_latest' || filter === 'subscribed_trending') {
      if (!userId) {
        return NextResponse.json({
          videos: [],
          pagination: { page, limit, hasMore: false },
        });
      }

      const subscriptions = await prisma.subscription.findMany({
        where: { userId },
        select: { channelId: true },
      });
      channelIds = subscriptions.map((s) => s.channelId);

      // Include user's own channel uploads in the feed
      const ownChannels = await prisma.channel.findMany({
        where: { ownerId: userId },
        select: { id: true },
      });
      const ownChannelIds = ownChannels.map((c) => c.id);
      channelIds = Array.from(new Set([...channelIds, ...ownChannelIds]));

      if (channelIds.length === 0) {
        return NextResponse.json({
          videos: [],
          pagination: { page, limit, hasMore: false },
        });
      }
    }

    const channelWhere: Prisma.VideoWhereInput =
      filter === 'subscribed_latest' || filter === 'subscribed_trending'
        ? {
            channelId: { in: channelIds },
            channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
          }
        : {
            OR: [
              { channelId: null },
              { channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) } },
            ],
          };

    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(userId);

    // Accepts both enum values and the Discover chip ids (e.g. `gaming`, `FOR_YOU`).
    let videoCategories: VideoCategory[] | undefined;
    if (category && category !== 'ALL') {
      const resolved = await resolveVideoCategories(category, userId ?? '');
      // "For you" with no saved interests means no filtering.
      if (!(category === FOR_YOU_CATEGORY && resolved.length === 0)) videoCategories = resolved;
    }

    const videoWhere: Prisma.VideoWhereInput = {
      status: 'READY',
      visibility: 'PUBLIC',
      moderationStatus: ModerationStatus.ACTIVE,
      uploader: visibleUserWhere(userId),
      ...videoAgeWhere(viewerIsAdult),
      ...postTypeWhere,
      ...(videoCategories ? { category: { in: videoCategories } } : {}),
      AND: [
        channelWhere,
        ...(search
          ? [
              {
                OR: [
                  { title: { contains: search, mode: 'insensitive' as const } },
                  { description: { contains: search, mode: 'insensitive' as const } },
                ],
              },
            ]
          : []),
      ],
    };

    // Fetch videos with channel and uploader info
    const videos = await prisma.video.findMany({
      where: videoWhere,
      select: {
        id: true,
        title: true,
        description: true,
        thumbnail: true,
        duration: true,
        createdAt: true,
        originalFile: true,
        postId: true,
        ...VIDEO_POLICY_SELECT,

        // Include transcodes for playback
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

            // total subscribers
            _count: {
              select: {
                subscribers: true,
              },
            },

            // check if current user is subscribed
            subscribers: userId
              ? {
                  where: {
                    userId,
                  },
                  select: {
                    id: true,
                  },
                }
              : false,
          },
        },

        stats: {
          select: {
            views: true,
            comments: true,
            likes: true,
          },
        },

        // For "liked by me"
        likes: userId
          ? {
              where: { userId },
              select: { id: true },
            }
          : false,

        // For "watch later" status
        watchLaters: userId
          ? {
              where: { userId },
              select: { id: true },
            }
          : false,

        // For TOTAL likes count
        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
      },
      orderBy: [{ createdAt: 'desc' }, { id: 'desc' }],
      skip: isTrending ? 0 : skip,
      // One extra row tells us whether another page exists without counting the whole table.
      take: isTrending ? 100 : limit + 1,
    });
    const hasMoreRows = !isTrending && videos.length > limit;
    if (hasMoreRows) videos.pop();

    const postIds = videos.map((v) => v.postId).filter((id): id is number => id !== null);
    const postsData =
      postIds.length > 0
        ? await prisma.post.findMany({
            where: { id: { in: postIds } },
            select: {
              id: true,
              postType: true,
              _count: {
                select: {
                  comments: true,
                  postLikes: true,
                },
              },
              postLikes: userId
                ? {
                    where: { userId },
                    select: { id: true },
                  }
                : {
                    where: { userId: '' },
                    select: { id: true },
                  },
            },
          })
        : [];
    const postDataMap = new Map(postsData.map((p) => [p.id, p]));

    let formattedVideos = videos.map((video) => {
      // Get the highest quality available transcode
      const transcode720 = video.transcodes.find((t) => t.quality === 'P720');
      const transcode480 = video.transcodes.find((t) => t.quality === 'P480');
      const bestTranscode = transcode720 || transcode480;

      // Map transcodes to sources format for video player
      const sources = video.transcodes
        .map((t) => ({
          label: videoQualityLabel(t.quality),
          src: fileNameToUrl(t.filePath) || '',
        }))
        .filter((s) => s.src); // Remove any null sources

      const filePath = bestTranscode?.filePath ?? video.originalFile ?? '';
      const postId = video.postId;
      const postData = postId ? postDataMap.get(postId) : null;

      const totalComments = postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0;
      // VideoStats.likes is the authoritative aggregate (kept in sync with VideoLike on every
      // like/unlike, and also carries real counts backfilled from imported YouTube videos, which
      // have no VideoLike rows of their own). Fall back to the relation count only if a video has
      // no stats row yet.
      const totalLikes =
        postId !== null ? postData?._count.postLikes ?? 0 : video.stats?.likes ?? video._count.likes ?? 0;
      const isLikedByMe = userId
        ? postId !== null
          ? postData
            ? postData.postLikes.length > 0
            : false
          : video.likes.length > 0
        : false;

      return {
        id: video.id,
        postId,
        postType: postData?.postType ?? null,
        title: video.title,
        description: video.description,
        thumbnail: fileNameToUrl(video.thumbnail),
        duration: video.duration,
        createdAt: video.createdAt,
        url: filePath ? fileNameToUrl(filePath) : '',
        sources: sources.length > 0 ? sources : undefined,
        ...resolveVideoPolicy(video, viewerIsAdult),

        uploader: {
          id: video.uploader.id,
          name: video.uploader.name,
          username: video.uploader.username,
          profilePhoto: video.uploader.profilePhoto,
        },
        channel: video.channel
          ? {
              id: video.channel.id,
              name: video.channel.name,
              handle: video.channel.handle,
              avatar: video.channel.avatar,
              subscriberCount: video.channel._count.subscribers,
              isSubscribedByMe: userId ? video.channel.subscribers.length > 0 : false,
            }
          : null,

        stats: {
          views: video.stats?.views ?? 0,
          comments: totalComments,
        },
        likedByMe: isLikedByMe,
        videoLikes: totalLikes,
        isInWatchLater: userId ? video.watchLaters.length > 0 : false,
      };
    });

    let hasMore = hasMoreRows;
    if (isTrending) {
      formattedVideos = formattedVideos.filter((video) => video.videoLikes > 0);
      formattedVideos.sort((a, b) => b.videoLikes - a.videoLikes);
      hasMore = skip + limit < formattedVideos.length;
      formattedVideos = formattedVideos.slice(skip, skip + limit);
    }

    return NextResponse.json({
      videos: formattedVideos,
      pagination: { page, limit, hasMore },
    });
  } catch (error) {
    console.error('Error fetching videos:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch videos' },
      { status: 500 },
    );
  }
}
