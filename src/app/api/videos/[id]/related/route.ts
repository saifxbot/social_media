import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

export const dynamic = 'force-dynamic';

interface RouteParams {
  params: Promise<{ id: string }>;
}

const BASE_WHERE = {
  status: 'READY' as const,
  visibility: 'PUBLIC' as const,
  moderationStatus: ModerationStatus.ACTIVE,
  OR: [{ aspectRatio: null }, { aspectRatio: { not: '9:16' } }],
  channel: { moderationStatus: ModerationStatus.ACTIVE },
};

const VIDEO_SELECT = (userId: string | undefined) =>
  ({
    id: true,
    title: true,
    description: true,
    thumbnail: true,
    duration: true,
    createdAt: true,
    originalFile: true,
    category: true,
    channelId: true,
    ...VIDEO_POLICY_SELECT,
    transcodes: {
      where: { status: 'READY' as const },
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
    videoScore: { select: { trendingScore: true } },
    likes: userId ? { where: { userId }, select: { id: true } } : false,
    _count: { select: { likes: true } },
  }) as const;

export async function GET(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  try {
    const videoId = Number(params.id);
    if (!Number.isInteger(videoId) || videoId <= 0) {
      return NextResponse.json({ error: 'Invalid video id' }, { status: 400 });
    }

    const [user] = await getServerUser();
    const userId = user?.id;

    // Fetch the target video metadata
    const targetVideo = await prisma.video.findUnique({
      where: { id: videoId },
      select: { category: true, channelId: true, uploaderId: true },
    });

    if (!targetVideo) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }
    if (userId && (await areUsersBlocked(userId, targetVideo.uploaderId))) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    const { category, channelId } = targetVideo;

    // ── CANDIDATE POOLS ──────────────────────────────────────────────────────

    // Pool 1: Same channel (most recent)
    const pool1Ids: number[] = [];
    if (channelId !== null) {
      const rows = await prisma.video.findMany({
        where: { ...BASE_WHERE, channelId, id: { not: videoId } },
        select: { id: true },
        orderBy: { createdAt: 'desc' },
        take: 10,
      });
      pool1Ids.push(...rows.map((v) => v.id));
    }

    // Pool 2: Same category, ranked by trending score
    const pool2Ids: number[] = [];
    {
      const exclude = [...pool1Ids, videoId];
      const rows = await prisma.video.findMany({
        where: {
          ...BASE_WHERE,
          category,
          id: { notIn: exclude },
        },
        select: { id: true },
        orderBy: { videoScore: { trendingScore: 'desc' } },
        take: 10,
      });
      pool2Ids.push(...rows.map((v) => v.id));
    }

    // Pool 3: Collaborative — users who watched this video also watched these
    const pool3Ids: number[] = [];
    {
      const coWatchers = await prisma.watchHistory.findMany({
        where: { videoId },
        select: { userId: true },
        take: 100,
      });
      const coWatcherIds = coWatchers.map((w) => w.userId);

      if (coWatcherIds.length > 0) {
        const exclude = new Set([...pool1Ids, ...pool2Ids, videoId]);
        const rows = await prisma.watchHistory.findMany({
          where: {
            userId: { in: coWatcherIds },
            videoId: { notIn: [...exclude] },
          },
          select: { videoId: true },
          distinct: ['videoId'],
          take: 10,
        });
        pool3Ids.push(...rows.map((w) => w.videoId));
      }
    }

    // ── DEDUPLICATE + FETCH ───────────────────────────────────────────────────
    const candidateIds = [...new Set([...pool1Ids, ...pool2Ids, ...pool3Ids])];

    if (candidateIds.length === 0) {
      return NextResponse.json({ videos: [] });
    }

    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(userId);

    const candidates = await prisma.video.findMany({
      where: {
        id: { in: candidateIds },
        // Pool 3 (co-watched) ids come from watch history unfiltered, so moderation is
        // re-applied here for every pool, not just in pools 1-2.
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: ModerationStatus.ACTIVE,
        ...videoAgeWhere(viewerIsAdult),
        uploader: visibleUserWhere(userId),
        channel: { moderationStatus: ModerationStatus.ACTIVE, owner: visibleUserWhere(userId) },
      },
      select: VIDEO_SELECT(userId),
    });

    // ── RANK BY TRENDING SCORE ────────────────────────────────────────────────
    const ranked = [...candidates].sort(
      (a, b) => (b.videoScore?.trendingScore ?? 0) - (a.videoScore?.trendingScore ?? 0),
    );

    // ── FORMAT RESPONSE ───────────────────────────────────────────────────────
    const videos = ranked.slice(0, 15).map((video) => {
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

    return NextResponse.json({ videos });
  } catch (error) {
    console.error('Error fetching related videos:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Failed to fetch related videos', videos: [] },
      { status: 500 },
    );
  }
}
