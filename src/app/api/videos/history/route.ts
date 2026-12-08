import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

export async function GET() {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(user.id);

    const history = await prisma.watchHistory.findMany({
      where: {
        userId: user.id,
        video: {
          status: 'READY',
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          ...videoAgeWhere(viewerIsAdult),
          uploader: visibleUserWhere(user.id),
          OR: [{ channelId: null }, { channel: { owner: visibleUserWhere(user.id) } }],
        },
      },
      orderBy: {
        lastWatchedAt: 'desc',
      },
      take: 100,
      select: {
        lastWatchedAt: true,
        progress: true,
        completed: true,
        video: {
          select: {
            id: true,
            title: true,
            description: true,
            thumbnail: true,
            ...VIDEO_POLICY_SELECT,
            duration: true,
            createdAt: true,
            originalFile: true,
            aspectRatio: true,
            height: true,
            width: true,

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
              },
            },
            stats: {
              select: {
                views: true,
                likes: true,
                comments: true,
              },
            },
            likes: {
              where: {
                userId: user.id,
              },
              select: {
                userId: true,
              },
            },
            _count: {
              select: {
                likes: true,
                comments: true,
              },
            },
          },
        },
      },
    });

    const originalFiles = history.map((h) => h.video.originalFile).filter(Boolean);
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
            where: { id: { in: postIds }, user: visibleUserWhere(user.id) },
            select: {
              id: true,
              _count: {
                select: {
                  comments: true,
                  postLikes: true,
                },
              },
              postLikes: {
                where: { userId: user.id },
                select: { id: true },
              },
            },
          })
        : [];
    const postDataMap = new Map(postsData.map((p) => [p.id, p]));

    const videos = history.map((h) => {
      const video = h.video;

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
      const postId = fileToPostIdMap.get(video.originalFile) ?? null;
      const postData = postId ? postDataMap.get(postId) : null;

      return {
        ...video,
        postId,
        lastWatchedAt: h.lastWatchedAt,
        progress: h.progress,
        completed: h.completed,
        videoLikes: postId !== null ? postData?._count.postLikes ?? 0 : video._count.likes ?? 0,
        likedByMe: postId !== null ? (postData ? postData.postLikes.length > 0 : false) : video.likes.length > 0,
        thumbnail: fileNameToUrl(video.thumbnail),
        ...resolveVideoPolicy(video, viewerIsAdult),
        uploader: video.uploader
          ? {
              ...video.uploader,
              profilePhoto: fileNameToUrl(video.uploader.profilePhoto),
            }
          : null,
        channel: video.channel
          ? {
              ...video.channel,
              avatar: fileNameToUrl(video.channel.avatar),
            }
          : null,
        url: filePath ? fileNameToUrl(filePath) || '' : '',
        sources: sources.length > 0 ? sources : undefined,
        stats: {
          views: video.stats?.views ?? 0,
          comments: postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0,
        },
      };
    });

    return Response.json({ videos });
  } catch (error) {
    console.error('Error fetching watch history:', error);
    return Response.json(
      { error: error instanceof Error ? error.message : 'Internal server error' },
      { status: 500 },
    );
  }
}
