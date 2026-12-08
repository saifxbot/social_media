import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { bunnyDeleteVideo } from '@/lib/bunny';
import { getServerUser } from '@/lib/getServerUser';
import { isTieredPath, renditionFamily } from '@/lib/media/tiering';
import { deleteTieredMediaIfUnused } from '@/lib/media/tieredUsage';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { areUsersBlocked } from '@/lib/user-blocks';
import { ModerationStatus } from '@/types/definitions';
import { isViewerAdult, resolveVideoPolicy } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

interface RouteParams {
  params: Promise<{ id: string }>;
}

export async function GET(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  try {
    const videoId = Number(params.id);
    if (!Number.isInteger(videoId)) {
      return NextResponse.json({ error: 'Invalid video id' }, { status: 400 });
    }

    const [user] = await getServerUser();
    const userId = user?.id;

    const video = await prisma.video.findUnique({
      where: {
        id: videoId,
        moderationStatus: ModerationStatus.ACTIVE,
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
            moderationStatus: true,
            name: true,
            handle: true,
            avatar: true,
            _count: {
              select: {
                subscribers: true,
              },
            },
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
          },
        },

        likes: userId
          ? {
              where: { userId },
              select: { id: true },
            }
          : false,

        watchLaters: userId
          ? {
              where: { userId },
              select: { id: true },
            }
          : false,

        _count: {
          select: {
            likes: true,
            comments: true,
          },
        },
      },
    });

    if (!video) {
      // Taken down by a moderator: say so (410) instead of a bare "not found".
      const removed = await prisma.video.findUnique({ where: { id: videoId }, select: { moderationStatus: true } });
      if (removed?.moderationStatus === ModerationStatus.REMOVED_BY_ADMIN) {
        return NextResponse.json({ error: 'Content removed', removed: true }, { status: 410 });
      }
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }
    if (userId && (await areUsersBlocked(userId, video.uploader.id))) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }
    // A moderated channel takes its videos down with it.
    if (video.channel && video.channel.moderationStatus !== ModerationStatus.ACTIVE) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    // Check if the video has a parent post
    const visualMedia = video.originalFile
      ? await prisma.visualMedia.findFirst({
          where: { type: 'VIDEO', fileName: video.originalFile },
          select: { postId: true },
        })
      : null;
    const postId = visualMedia?.postId ?? null;
    const postData = postId
      ? await prisma.post.findUnique({
          where: { id: postId },
          select: {
            id: true,
            moderationStatus: true,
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
      : null;
    // The same video is reachable through its parent post; removing that post removes the video.
    if (postData && postData.moderationStatus !== ModerationStatus.ACTIVE) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    const totalComments = postId !== null ? postData?._count.comments ?? 0 : video._count.comments ?? 0;
    const totalLikes = postId !== null ? postData?._count.postLikes ?? 0 : video._count.likes ?? 0;
    const isLikedByMe = userId
      ? postId !== null
        ? postData
          ? postData.postLikes.length > 0
          : false
        : video.likes.length > 0
      : false;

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

    // Under-18 viewers of an age-restricted video get no playback URLs at all.
    const policy = resolveVideoPolicy(video, video.isAgeRestricted ? await isViewerAdult(userId) : null);
    const playable = policy.ageGate !== 'BLOCKED';

    return NextResponse.json({
      video: {
        id: video.id,
        postId,
        title: video.title,
        description: video.description,
        thumbnail: fileNameToUrl(video.thumbnail),
        duration: video.duration,
        createdAt: video.createdAt,
        url: playable && filePath ? fileNameToUrl(filePath) : '',
        sources: playable && sources.length > 0 ? sources : undefined,
        ...policy,
        category: video.category,
        videoTitle: video.title,

        uploader: video.uploader,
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
      },
    });
  } catch (error) {
    console.error('Error fetching video:', error);
    return NextResponse.json(
      {
        error: error instanceof Error ? error.message : 'Unknown error',
      },
      { status: 500 },
    );
  }
}

export async function DELETE(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  try {
    const videoId = Number(params.id);
    if (!Number.isInteger(videoId)) {
      return NextResponse.json({ error: 'Invalid video id' }, { status: 400 });
    }

    const [user] = await getServerUser();
    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { uploaderId: true, originalFile: true, videoFileName: true, transcodes: { select: { filePath: true } } },
    });

    if (!video) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    if (video.uploaderId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.video.delete({
      where: { id: videoId },
    });

    await bunnyDeleteVideo(String(videoId));

    // Tiered files live on HostBrr (plus an R2 copy while popular), not on Bunny; delete each
    // rendition family that no other video or post uses (a migrated original is its own family).
    const files = [video.originalFile, video.videoFileName, ...video.transcodes.map((t) => t.filePath)];
    const tiered = [...new Map(files.filter(isTieredPath).map((p) => [renditionFamily(p)[0], p])).values()];
    const removed = await Promise.allSettled(tiered.map((filePath) => deleteTieredMediaIfUnused(filePath)));
    removed.forEach((result, i) => {
      if (result.status === 'rejected') console.error(`Could not delete tiered file ${tiered[i]}:`, result.reason);
    });

    return NextResponse.json({
      success: true,
      message: 'Video deleted successfully',
    });
  } catch (error) {
    console.error('Error deleting video:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  }
}

export async function PATCH(req: NextRequest, props: RouteParams) {
  const params = await props.params;
  try {
    const videoId = Number(params.id);
    if (!Number.isInteger(videoId)) {
      return NextResponse.json({ error: 'Invalid video id' }, { status: 400 });
    }

    const [user] = await getServerUser();
    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const blocked = await rejectIfSanctioned(user.id);
    if (blocked) return blocked;

    const video = await prisma.video.findUnique({
      where: { id: videoId },
      select: { uploaderId: true },
    });

    if (!video) {
      return NextResponse.json({ error: 'Video not found' }, { status: 404 });
    }

    if (video.uploaderId !== user.id) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await req.json();
    const updateData: { title?: string; description?: string } = {};

    if (typeof body.title === 'string' && body.title.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const titleMod = await moderateContent(body.title.trim());
      if (!titleMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(titleMod) }, { status: 422 });
      }
      updateData.title = body.title.trim();
    }

    if (typeof body.description === 'string' && body.description.trim()) {
      const { moderateContent, getModerationErrorMessage } = await import('@/lib/contentModeration');
      const descMod = await moderateContent(body.description.trim());
      if (!descMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(descMod) }, { status: 422 });
      }
      updateData.description = body.description.trim();
    }

    const updated = await prisma.video.update({
      where: { id: videoId },
      data: updateData,
    });

    return NextResponse.json({ success: true, video: updated });
  } catch (error) {
    console.error('Error updating video:', error);
    return NextResponse.json(
      { error: error instanceof Error ? error.message : 'Unknown error' },
      { status: 500 },
    );
  }
}

