import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { visibleUserWhere } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere, VIDEO_POLICY_SELECT } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';
import { recordVideoSave } from '@/lib/analytics/record-video-save';

export async function GET() {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    // A viewer known to be under 18 isn't shown age-restricted videos.
    const viewerIsAdult = await isViewerAdult(user.id);

    const watchLaters = await prisma.watchLater.findMany({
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
        createdAt: 'desc',
      },
      select: {
        id: true,
        createdAt: true,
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
              },
            },

            stats: {
              select: {
                views: true,
                comments: true,
              },
            },

            likes: {
              where: { userId: user.id },
              select: { id: true },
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

    // Fetch corresponding VisualMedia records to get the postId
    const originalFiles = watchLaters.map((wl) => wl.video.originalFile).filter(Boolean);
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

    const videos = watchLaters.map((wl) => {
      const video = wl.video;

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
        .filter((s) => s.src);

      const filePath = bestTranscode?.filePath ?? video.originalFile ?? '';
      const postId = fileToPostIdMap.get(video.originalFile) ?? null;
      const postData = postId ? postDataMap.get(postId) : null;

      return {
        id: video.id,
        postId,
        title: video.title,
        description: video.description,
        thumbnail: fileNameToUrl(video.thumbnail),
        ...resolveVideoPolicy(video, viewerIsAdult),
        duration: video.duration,
        createdAt: video.createdAt,
        url: filePath ? fileNameToUrl(filePath) || '' : '',
        sources: sources.length > 0 ? sources : undefined,
        addedAt: wl.createdAt, // AddedAt field for grouping in UI
        watchLaterId: wl.id,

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
            }
          : null,

        stats: {
          views: video.stats?.views ?? 0,
          comments: postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0,
        },
        likedByMe: postId !== null ? (postData ? postData.postLikes.length > 0 : false) : video.likes.length > 0,
        videoLikes: postId !== null ? postData?._count.postLikes ?? 0 : video._count.likes ?? 0,
      };
    });

    return Response.json({ videos });
  } catch (error) {
    console.error('Error fetching watch later:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}

export async function POST(req: Request) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const videoId = Number(body.videoId);

    if (isNaN(videoId) || videoId <= 0) {
      return Response.json({ error: 'Invalid videoId' }, { status: 400 });
    }

    const videoExists = await prisma.video.findUnique({
      where: { id: videoId },
      select: { id: true },
    });

    if (!videoExists) {
      return Response.json({ error: 'Video not found' }, { status: 404 });
    }

    const { count } = await prisma.watchLater.createMany({
      data: [{ userId: user.id, videoId }],
      skipDuplicates: true,
    });

    if (count === 1) {
      await recordVideoSave(user.id, videoId, req.headers.get('user-agent'));
    }

    return Response.json({ ok: true, added: count === 1 });
  } catch (error) {
    console.error('Error adding to watch later:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}

export async function DELETE(req: Request) {
  try {
    const [user] = await getServerUser();

    if (!user) {
      return Response.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const { searchParams } = new URL(req.url);
    const videoIdString = searchParams.get('videoId');

    if (videoIdString) {
      const videoId = Number(videoIdString);

      if (isNaN(videoId) || videoId <= 0) {
        return Response.json({ error: 'Invalid videoId' }, { status: 400 });
      }

      await prisma.watchLater.deleteMany({
        where: {
          userId: user.id,
          videoId,
        },
      });
    } else {
      // Clear all watch later items for this user
      await prisma.watchLater.deleteMany({
        where: {
          userId: user.id,
        },
      });
    }

    return Response.json({ ok: true });
  } catch (error) {
    console.error('Error deleting from watch later:', error);
    return Response.json({ error: error instanceof Error ? error.message : 'Internal server error' }, { status: 500 });
  }
}
