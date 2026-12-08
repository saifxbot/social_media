import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { ModerationStatus } from '@/types/definitions';
import { areUsersBlocked } from '@/lib/user-blocks';
import { validateGenderInteraction } from '@/lib/genderRestriction';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

export async function GET(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [viewer] = await getServerUser();
  const viewerId = viewer?.id;
  if (viewerId && (await areUsersBlocked(viewerId, params.userId))) {
    return NextResponse.json(null, { status: 404 });
  }
  if (viewerId && !(await validateGenderInteraction(viewerId, params.userId)).isAllowed) {
    return NextResponse.json(null, { status: 404 });
  }

  // A viewer known to be under 18 isn't shown age-restricted videos.
  const viewerIsAdult = await isViewerAdult(viewerId);

  const videos = await prisma.video.findMany({
    where: {
      uploaderId: params.userId,
      status: 'READY',
      visibility: 'PUBLIC',
      moderationStatus: ModerationStatus.ACTIVE,
      ...videoAgeWhere(viewerIsAdult),
    },
    select: {
      id: true,
      ...VIDEO_POLICY_SELECT,
      title: true,
      description: true,
      thumbnail: true,
      duration: true,
      createdAt: true,
      originalFile: true,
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
          ...(viewerId ? { subscribers: { where: { userId: viewerId }, select: { id: true } } } : {}),
        },
      },
      stats: { select: { views: true, comments: true } },
      likes: viewerId ? { where: { userId: viewerId }, select: { id: true } } : false,
      _count: { select: { likes: true, comments: true } },
    },
    orderBy: { createdAt: 'desc' },
    take: 24,
  });

  // Fetch corresponding VisualMedia records to get the postId
  const originalFiles = videos.map((v) => v.originalFile).filter(Boolean);
  const visualMedias =
    originalFiles.length > 0
      ? await prisma.visualMedia.findMany({
          where: {
            type: 'VIDEO',
            fileName: { in: originalFiles },
          },
          select: {
            fileName: true,
            postId: true,
          },
        })
      : [];
  const fileToPostIdMap = new Map(visualMedias.map((vm) => [vm.fileName, vm.postId]));

  const postIds = Array.from(fileToPostIdMap.values()).filter((id): id is number => id !== null);
  const postsData =
    postIds.length > 0
      ? await prisma.post.findMany({
          where: { id: { in: postIds } },
          select: {
            id: true,
            _count: {
              select: {
                comments: true,
                postLikes: true,
              },
            },
            postLikes: viewerId
              ? {
                  where: { userId: viewerId },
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

  return NextResponse.json({
    videos: videos.map((video) => {
      const transcode720 = video.transcodes.find((t) => t.quality === 'P720');
      const transcode480 = video.transcodes.find((t) => t.quality === 'P480');
      const bestTranscode = transcode720 || transcode480;

      const sources = video.transcodes
        .map((t) => ({
          label: videoQualityLabel(t.quality),
          src: fileNameToUrl(t.filePath) || '',
        }))
        .filter((s) => s.src);

      const postId = fileToPostIdMap.get(video.originalFile) ?? null;
      const postData = postId ? postDataMap.get(postId) : null;

      const totalComments = postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0;
      const totalLikes = postId !== null ? postData?._count.postLikes ?? 0 : video._count.likes ?? 0;
      const isLikedByMe = viewerId
        ? postId !== null
          ? postData
            ? postData.postLikes.length > 0
            : false
          : video.likes.length > 0
        : false;

      return {
        id: video.id,
        postId,
        title: video.title,
        description: video.description,
        thumbnail: fileNameToUrl(video.thumbnail),
        duration: video.duration,
        createdAt: video.createdAt,
        url: fileNameToUrl(bestTranscode?.filePath ?? video.originalFile ?? '') ?? '',
        sources: sources.length > 0 ? sources : undefined,
        ...resolveVideoPolicy(video, viewerIsAdult),
        uploader: video.uploader,
        channel: video.channel
          ? {
              id: video.channel.id,
              name: video.channel.name,
              handle: video.channel.handle,
              avatar: video.channel.avatar,
              subscriberCount: video.channel._count.subscribers,
              isSubscribedByMe: viewerId ? (video.channel as any).subscribers?.length > 0 : false,
            }
          : null,
        stats: { views: video.stats?.views ?? 0, comments: totalComments },
        videoLikes: totalLikes,
        likedByMe: isLikedByMe,
      };
    }),
  });
}
