import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { VideoCategory } from '@prisma/client';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';
import { EMPTY_INTEREST_PROFILE } from '@/lib/interests/contentCategories';
import { getInterestContentProfile } from '@/lib/interests/interestProfile';

export const dynamic = 'force-dynamic';

const FALLBACK_CATEGORIES: VideoCategory[] = [VideoCategory.EDUCATION, VideoCategory.ENTERTAINMENT, VideoCategory.TECH];

// Interests are the only signal for a brand-new viewer, so they weigh most then and fade as watch
// history (topCategories) takes over: INTEREST_WEIGHT / (1 + watched / INTEREST_FADE_VIDEOS), i.e.
// full strength at 0 videos watched and half at INTEREST_FADE_VIDEOS.
const INTEREST_WEIGHT = 0.2;
const INTEREST_FADE_VIDEOS = 30;
const INTEREST_POOL_CATEGORIES = 5;

// Base filter applied to all pools — only public, ready, non-short, non-moderated videos
const BASE_WHERE = {
  status: 'READY' as const,
  visibility: 'PUBLIC' as const,
  moderationStatus: ModerationStatus.ACTIVE,
  OR: [{ aspectRatio: null }, { aspectRatio: { not: '9:16' } }],
  channel: { moderationStatus: ModerationStatus.ACTIVE },
};

export async function GET(req: NextRequest) {
  try {
    const [user] = await getServerUser();
    const userId = user?.id;

    const { searchParams } = new URL(req.url);
    const limit = Math.min(parseInt(searchParams.get('limit') || '20'), 50);
    const page = Math.max(parseInt(searchParams.get('page') || '1'), 1);

    // ── USER CONTEXT ─────────────────────────────────────────────────────────
    let subscribedChannelIds: number[] = [];
    let watchedVideoIds: number[] = [];
    let completedVideoIds = new Set<number>();
    let topCategories: VideoCategory[] = FALLBACK_CATEGORIES;
    let interestProfile = EMPTY_INTEREST_PROFILE;

    // Metrics-derived tuning — overridden below when UserContentMetrics exists
    let discoveryRate30d = 0.4; // default mid (neither insular nor heavy discoverer)
    let contentDiversityScore30d = 1.0; // default healthy (no cap needed)

    if (userId) {
      const [subscriptions, watchHistory, contentMetrics, interests] = await Promise.all([
        prisma.subscription.findMany({
          where: { userId },
          select: { channelId: true },
        }),
        prisma.watchHistory.findMany({
          where: { userId },
          select: { videoId: true, completed: true, video: { select: { category: true } } },
        }),
        prisma.userContentMetrics.findUnique({
          where: { userId },
          select: {
            categoryAffinity30d: true,
            contentDiversityScore30d: true,
            discoveryRate30d: true,
          },
        }),
        getInterestContentProfile(userId),
      ]);
      interestProfile = interests;

      subscribedChannelIds = subscriptions.map((s) => s.channelId);
      watchedVideoIds = watchHistory.map((w) => w.videoId);
      completedVideoIds = new Set(watchHistory.filter((w) => w.completed).map((w) => w.videoId));

      // Derive top categories from watch history (fallback — used when no metrics yet)
      const categoryCount = new Map<VideoCategory, number>();
      watchHistory.forEach((w) => {
        const cat = w.video.category;
        categoryCount.set(cat, (categoryCount.get(cat) ?? 0) + 1);
      });
      if (categoryCount.size > 0) {
        topCategories = [...categoryCount.entries()]
          .sort((a, b) => b[1] - a[1])
          .slice(0, 3)
          .map(([cat]) => cat);
      }

      // Override with UserContentMetrics when available (more accurate than raw count)
      if (contentMetrics) {
        discoveryRate30d = contentMetrics.discoveryRate30d;
        contentDiversityScore30d = contentMetrics.contentDiversityScore30d;

        const affinity = contentMetrics.categoryAffinity30d as Record<string, number> | null;
        if (affinity) {
          const cats = Object.entries(affinity)
            .sort((a, b) => b[1] - a[1])
            .slice(0, 3)
            .map(([cat]) => cat as VideoCategory)
            .filter((cat) => (Object.values(VideoCategory) as string[]).includes(cat));
          if (cats.length > 0) topCategories = cats;
        }
      }
    }

    // A viewer with interests but no behaviour yet gets those instead of the generic fallback.
    const interestCategories = interestProfile.video.map((c) => c.category);
    if (topCategories === FALLBACK_CATEGORIES && interestCategories.length > 0) {
      topCategories = interestCategories.slice(0, 3);
    }

    // ── CANDIDATE POOLS ──────────────────────────────────────────────────────

    // Pool 1: Videos from subscribed channels (most recent first)
    const pool1Ids: number[] = [];
    if (subscribedChannelIds.length > 0) {
      const rows = await prisma.video.findMany({
        where: {
          ...BASE_WHERE,
          uploader: visibleUserWhere(userId),
          channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
          channelId: { in: subscribedChannelIds },
          ...(watchedVideoIds.length > 0 && { id: { notIn: watchedVideoIds } }),
        },
        select: { id: true },
        orderBy: { createdAt: 'desc' },
        take: 30,
      });
      pool1Ids.push(...rows.map((v) => v.id));
    }

    // Pool 2: Interest-match — top watched categories, ranked by trending score
    const pool2Ids: number[] = [];
    {
      const exclude = [...pool1Ids, ...watchedVideoIds];
      const rows = await prisma.video.findMany({
        where: {
          ...BASE_WHERE,
          uploader: visibleUserWhere(userId),
          channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
          category: { in: [...new Set([...topCategories, ...interestCategories.slice(0, INTEREST_POOL_CATEGORIES)])] },
          ...(exclude.length > 0 && { id: { notIn: exclude } }),
        },
        select: { id: true },
        orderBy: { videoScore: { trendingScore: 'desc' } },
        take: 30,
      });
      pool2Ids.push(...rows.map((v) => v.id));
    }

    // Pool 3: Collaborative — co-watchers' videos
    const pool3Ids: number[] = [];
    if (userId && watchedVideoIds.length > 0) {
      const recentWatched = watchedVideoIds.slice(-50);
      const coWatchers = await prisma.watchHistory.findMany({
        where: { videoId: { in: recentWatched }, userId: { not: userId } },
        select: { userId: true },
        distinct: ['userId'],
        take: 50,
      });
      const coWatcherIds = coWatchers.map((w) => w.userId);
      if (coWatcherIds.length > 0) {
        const exclude = [...pool1Ids, ...pool2Ids, ...watchedVideoIds];
        const rows = await prisma.watchHistory.findMany({
          where: {
            userId: { in: coWatcherIds },
            ...(exclude.length > 0 && { videoId: { notIn: exclude } }),
          },
          select: { videoId: true },
          distinct: ['videoId'],
          take: 30,
        });
        pool3Ids.push(...rows.map((w) => w.videoId));
      }
    }

    // Pool 4: Global trending — cold-start fallback + discovery booster
    // Pool size scales inversely with the user's existing discovery rate:
    // insular users (low rate) get more global/trending content pushed their way.
    const pool4Take = discoveryRate30d < 0.3 ? 35 : discoveryRate30d > 0.6 ? 10 : 20;
    const alreadySeen = [...pool1Ids, ...pool2Ids, ...pool3Ids, ...watchedVideoIds];
    const pool4Rows = await prisma.videoScore.findMany({
      where: {
        trendingScore: { gt: 0 },
        video: {
          status: 'READY',
          visibility: 'PUBLIC',
          moderationStatus: ModerationStatus.ACTIVE,
          OR: [{ aspectRatio: null }, { aspectRatio: { not: '9:16' } }],
          channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
          uploader: visibleUserWhere(userId),
          ...(alreadySeen.length > 0 && { id: { notIn: alreadySeen } }),
        },
      },
      orderBy: { trendingScore: 'desc' },
      select: { videoId: true },
      take: pool4Take,
    });
    const pool4Ids = pool4Rows.map((r) => r.videoId);

    // ── DEDUPLICATE ───────────────────────────────────────────────────────────
    const candidateIds = [...new Set([...pool1Ids, ...pool2Ids, ...pool3Ids, ...pool4Ids])];

    if (candidateIds.length === 0) {
      return NextResponse.json({
        videos: [],
        pagination: { page, limit, totalCount: 0, totalPages: 0, hasMore: false },
        isPersonalized: !!userId,
      });
    }

    // ── FETCH FULL CANDIDATE DATA ─────────────────────────────────────────────
    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(userId);

    const candidates = await prisma.video.findMany({
      where: {
        id: { in: candidateIds },
        // Co-watched ids come from watch history unfiltered, so moderation is
        // re-applied here for every pool.
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: ModerationStatus.ACTIVE,
        ...videoAgeWhere(viewerIsAdult),
        uploader: visibleUserWhere(userId),
        channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
      },
      select: {
        id: true,
        title: true,
        description: true,
        thumbnail: true,
        duration: true,
        createdAt: true,
        originalFile: true,
        category: true,
        channelId: true,
        uploaderId: true,
        ...VIDEO_POLICY_SELECT,
        transcodes: {
          where: { status: 'READY' },
          select: { quality: true, filePath: true },
        },
        uploader: {
          select: { id: true, name: true, username: true, profilePhoto: true },
        },
        channel: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
            _count: { select: { subscribers: true } },
            subscribers: userId ? { where: { userId }, select: { id: true } } : false,
          },
        },
        stats: { select: { views: true, comments: true } },
        videoScore: { select: { trendingScore: true, engagementRate: true } },
        likes: userId ? { where: { userId }, select: { id: true } } : false,
        _count: { select: { likes: true } },
      },
    });

    // ── RANKING ───────────────────────────────────────────────────────────────
    const maxTrending = Math.max(...candidates.map((v) => v.videoScore?.trendingScore ?? 0), 1);
    const topCategorySet = new Set(topCategories as string[]);
    const subscribedSet = new Set(subscribedChannelIds);
    const interestScore = new Map<string, number>(interestProfile.video.map((c) => [c.category, c.score]));
    const interestWeight = INTEREST_WEIGHT / (1 + watchedVideoIds.length / INTEREST_FADE_VIDEOS);
    const now = Date.now();

    const scored = candidates.map((video) => {
      const T = (video.videoScore?.trendingScore ?? 0) / maxTrending;
      const C = topCategorySet.has(video.category) ? 1 : 0;
      const E = Math.min(video.videoScore?.engagementRate ?? 0, 1);
      const S = video.channelId !== null && subscribedSet.has(video.channelId) ? 1 : 0;
      const daysSince = (now - new Date(video.createdAt).getTime()) / 86_400_000;
      const R = 1 / (1 + daysSince / 30);
      const I = interestScore.get(video.category) ?? 0;
      return { video, score: 0.25 * T + 0.3 * C + 0.2 * E + 0.15 * S + 0.1 * R + interestWeight * I };
    });

    // ── POST-RANKING FILTERS + SORT ───────────────────────────────────────────
    const filtered = scored
      .filter(({ video }) => {
        if (userId && video.uploaderId === userId) return false;
        if (completedVideoIds.has(video.id)) return false;
        return true;
      })
      .sort((a, b) => b.score - a.score);

    // Diversity cap: when content_diversity_score is low (< 0.3), prevent any
    // single category from taking more than 50% of results (filter bubble guard).
    let cappedFiltered = filtered;
    if (contentDiversityScore30d < 0.3) {
      const maxPerCategory = Math.max(1, Math.ceil(filtered.length * 0.5));
      const catCounts: Record<string, number> = {};
      cappedFiltered = filtered.filter(({ video }) => {
        catCounts[video.category] = (catCounts[video.category] || 0) + 1;
        return catCounts[video.category] <= maxPerCategory;
      });
    }

    // ── PAGINATION ────────────────────────────────────────────────────────────
    const totalCount = cappedFiltered.length;
    const skip = (page - 1) * limit;
    const pageVideos = cappedFiltered.slice(skip, skip + limit);

    // ── FORMAT RESPONSE ───────────────────────────────────────────────────────
    const formatted = pageVideos.map(({ video }) => {
      const transcode720 = video.transcodes.find((t) => t.quality === 'P720');
      const transcode480 = video.transcodes.find((t) => t.quality === 'P480');
      const bestTranscode = transcode720 || transcode480;
      const filePath = bestTranscode?.filePath ?? video.originalFile ?? '';
      const sources = video.transcodes
        .map((t) => ({
          label: videoQualityLabel(t.quality),
          src: fileNameToUrl(t.filePath) || '',
        }))
        .filter((s) => s.src);

      return {
        id: video.id,
        title: video.title,
        description: video.description,
        thumbnail: fileNameToUrl(video.thumbnail),
        duration: video.duration,
        createdAt: video.createdAt,
        url: fileNameToUrl(filePath),
        category: video.category,
        sources,
        postId: null,
        ...resolveVideoPolicy(video, viewerIsAdult),
        uploader: video.uploader,
        channel: video.channel
          ? {
              id: video.channel.id,
              name: video.channel.name,
              handle: video.channel.handle,
              avatar: video.channel.avatar ?? '',
              subscriberCount: video.channel._count.subscribers,
              isSubscribedByMe: userId ? (video.channel.subscribers as { id: number }[]).length > 0 : false,
            }
          : null,
        stats: {
          views: video.stats?.views ?? 0,
          comments: video.stats?.comments ?? 0,
        },
        likedByMe: userId ? (video.likes as { id: number }[]).length > 0 : false,
        videoLikes: video._count.likes,
      };
    });

    return NextResponse.json({
      videos: formatted,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
        hasMore: skip + pageVideos.length < totalCount,
      },
      isPersonalized: !!userId,
    });
  } catch (error) {
    console.error('Error fetching video recommendations:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch recommendations', videos: [] },
      { status: 500 },
    );
  }
}
