import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { isViewerAdult, resolveVideoPolicy } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

export async function GET(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const playlistId = parseInt(params.id, 10);
    if (Number.isNaN(playlistId)) {
      return NextResponse.json({ error: 'Invalid playlist ID' }, { status: 400 });
    }

    const userId = await getUserId(request).catch(() => null);

    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      include: {
        channel: {
          select: {
            id: true,
            name: true,
            handle: true,
            avatar: true,
            ownerId: true,
          },
        },
        user: {
          select: {
            id: true,
            name: true,
            username: true,
          },
        },
        items: {
          orderBy: { position: 'asc' },
          include: {
            video: {
              include: {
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
            },
          },
        },
      },
    });

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found' }, { status: 404 });
    }

    // Authorization check for PRIVATE playlists
    const isAuthorizedOwner = playlist.channel ? playlist.channel.ownerId === userId : playlist.userId === userId;

    if (playlist.visibility === 'PRIVATE' && !isAuthorizedOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    // Extract original files to fetch postIds
    const originalFiles = playlist.items
      .map((item) => item.video?.originalFile)
      .filter((file): file is string => !!file);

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

    // Viewer's age is only looked up when the playlist actually has an age-restricted video.
    const viewerIsAdult = playlist.items.some((item) => item.video?.isAgeRestricted)
      ? await isViewerAdult(userId ?? undefined)
      : null;

    // Format all videos
    const formattedVideos = playlist.items
      .map((item) => item.video)
      .filter(
        (video) =>
          video !== null &&
          video.status === 'READY' &&
          video.visibility === 'PUBLIC' &&
          video.moderationStatus === 'ACTIVE',
      )
      .map((video) => {
        const transcode720 = video!.transcodes.find((t) => t.quality === 'P720');
        const transcode480 = video!.transcodes.find((t) => t.quality === 'P480');
        const bestTranscode = transcode720 || transcode480;

        const sources = video!.transcodes
          .map((t) => ({
            label: videoQualityLabel(t.quality),
            src: fileNameToUrl(t.filePath) || '',
          }))
          .filter((s) => s.src);

        const filePath = bestTranscode?.filePath ?? video!.originalFile ?? '';
        const policy = resolveVideoPolicy(video!, viewerIsAdult);
        const playable = policy.ageGate !== 'BLOCKED';
        const postId = fileToPostIdMap.get(video!.originalFile ?? '') ?? null;
        const postData = postId ? postDataMap.get(postId) : null;

        const totalComments = postId !== null ? postData?._count.comments ?? 0 : video!._count.comments ?? 0;
        const totalLikes = postId !== null ? postData?._count.postLikes ?? 0 : video!._count.likes ?? 0;
        const isLikedByMe = userId
          ? postId !== null
            ? postData
              ? postData.postLikes.length > 0
              : false
            : video!.likes.length > 0
          : false;

        return {
          id: video!.id,
          postId,
          postType: postData?.postType ?? null,
          title: video!.title,
          description: video!.description,
          thumbnail: fileNameToUrl(video!.thumbnail),
          duration: video!.duration,
          createdAt: video!.createdAt,
          url: playable && filePath ? fileNameToUrl(filePath) : '',
          sources: playable && sources.length > 0 ? sources : undefined,
          ...policy,

          uploader: {
            id: video!.uploader.id,
            name: video!.uploader.name,
            username: video!.uploader.username,
            profilePhoto: video!.uploader.profilePhoto,
          },
          channel: video!.channel
            ? {
                id: video!.channel.id,
                name: video!.channel.name,
                handle: video!.channel.handle,
                avatar: video!.channel.avatar,
                subscriberCount: video!.channel._count.subscribers,
                isSubscribedByMe: userId ? video!.channel.subscribers.length > 0 : false,
              }
            : null,

          stats: {
            views: video!.stats?.views ?? 0,
            comments: totalComments,
          },
          likedByMe: isLikedByMe,
          videoLikes: totalLikes,
          isInWatchLater: userId ? video!.watchLaters.length > 0 : false,
        };
      });

    return NextResponse.json({
      playlist: {
        id: playlist.id,
        title: playlist.title,
        thumbnail: fileNameToUrl(playlist.thumbnail ?? playlist.items[0]?.video?.thumbnail ?? null),
        description: playlist.description,
        visibility: playlist.visibility,
        channelId: playlist.channelId,
        channel: playlist.channel,
      },
      videos: formattedVideos,
    });
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Error fetching playlist:', error);
    return NextResponse.json({ error: 'Failed to fetch playlist' }, { status: 500 });
  }
}

export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const playlistId = parseInt(params.id, 10);
    if (Number.isNaN(playlistId)) {
      return NextResponse.json({ error: 'Invalid playlist ID' }, { status: 400 });
    }

    // Find the playlist and verify ownership
    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      select: {
        channel: {
          select: { ownerId: true },
        },
        userId: true,
      },
    });

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found' }, { status: 404 });
    }

    const isAuthorizedOwner = playlist.channel ? playlist.channel.ownerId === userId : playlist.userId === userId;

    if (!isAuthorizedOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    await prisma.playlist.delete({
      where: { id: playlistId },
    });

    return NextResponse.json({ success: true });
  } catch (error) {
    console.error('Error deleting playlist:', error);
    return NextResponse.json({ error: 'Failed to delete playlist' }, { status: 500 });
  }
}

export async function PATCH(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    if (!userId) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const playlistId = parseInt(params.id, 10);
    if (Number.isNaN(playlistId)) {
      return NextResponse.json({ error: 'Invalid playlist ID' }, { status: 400 });
    }

    const playlist = await prisma.playlist.findUnique({
      where: { id: playlistId },
      select: {
        channel: { select: { ownerId: true } },
        userId: true,
        title: true,
        description: true,
      },
    });

    if (!playlist) {
      return NextResponse.json({ error: 'Playlist not found' }, { status: 404 });
    }

    const isAuthorizedOwner = playlist.channel ? playlist.channel.ownerId === userId : playlist.userId === userId;
    if (!isAuthorizedOwner) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    const body = await request.json();
    const updateData: { title?: string; description?: string; visibility?: any } = {};

    // Instant gates only; AI runs after save so model warmup/busy never blocks edits.
    const { moderateContentInstantGates, getModerationErrorMessage } = await import(
      '@/lib/contentModeration'
    );
    type DeferredField = { field: 'title' | 'description'; submitted: string; previous: string | null };
    const fieldsToDefer: DeferredField[] = [];

    if (typeof body.title === 'string' && body.title.trim()) {
      const titleTrimmed = body.title.trim();
      const titleMod = await moderateContentInstantGates(titleTrimmed);
      if (!titleMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(titleMod) }, { status: 422 });
      }
      updateData.title = titleTrimmed;
      if (
        titleTrimmed !== playlist.title &&
        !titleMod.isSacred &&
        titleMod.source !== 'llm'
      ) {
        fieldsToDefer.push({
          field: 'title',
          submitted: titleTrimmed,
          previous: playlist.title,
        });
      }
    }

    if (typeof body.description === 'string' && body.description.trim()) {
      const descTrimmed = body.description.trim();
      const descMod = await moderateContentInstantGates(descTrimmed);
      if (!descMod.allowed) {
        return NextResponse.json({ errorMessage: getModerationErrorMessage(descMod) }, { status: 422 });
      }
      updateData.description = descTrimmed;
      if (
        descTrimmed !== (playlist.description ?? '') &&
        !descMod.isSacred &&
        descMod.source !== 'llm'
      ) {
        fieldsToDefer.push({
          field: 'description',
          submitted: descTrimmed,
          previous: playlist.description,
        });
      }
    }

    if (body.visibility) {
      updateData.visibility = body.visibility;
    }

    const updated = await prisma.playlist.update({
      where: { id: playlistId },
      data: updateData,
    });

    if (fieldsToDefer.length > 0) {
      const { scheduleDeferredPlaylistModeration } = await import(
        '@/lib/moderation/deferredPlaylistModeration'
      );
      scheduleDeferredPlaylistModeration({
        playlistId,
        userId,
        fields: fieldsToDefer,
      });
    }

    return NextResponse.json({ playlist: updated });
  } catch (error) {
    console.error('Error updating playlist:', error);
    return NextResponse.json({ error: 'Failed to update playlist' }, { status: 500 });
  }
}

