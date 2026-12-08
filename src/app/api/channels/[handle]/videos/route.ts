import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { areUsersBlocked } from '@/lib/user-blocks';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere } from '@/lib/moderation/videoPolicy';

export async function GET(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const userId = await getUserId(request);
    const { handle } = params;

    // Find channel by handle
    const channel = await prisma.channel.findUnique({
      where: { handle },
      select: {
        id: true,
        ownerId: true,
        moderationStatus: true,
      },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    if (userId && (await areUsersBlocked(userId, channel.ownerId))) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    // If authenticated, check if user owns the channel
    const isOwner = userId === channel.ownerId;

    if (channel.moderationStatus !== 'ACTIVE' && !isOwner) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    // A viewer known to be under 18 isn't shown age-restricted videos (owners see all of theirs).
    const viewerIsAdult = await isViewerAdult(userId ?? undefined);

    // Fetch videos for this channel
    // If owner, show all videos; otherwise only show public, ready, active videos
    const videos = await prisma.video.findMany({
      where: {
        channelId: channel.id,
        ...(isOwner
          ? {}
          : { status: 'READY', visibility: 'PUBLIC', moderationStatus: 'ACTIVE', ...videoAgeWhere(viewerIsAdult) }),
      },
      include: {
        stats: {
          select: {
            views: true,
            likes: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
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
              post: {
                select: {
                  postType: true,
                  liveStream: {
                    select: {
                      id: true,
                    },
                  },
                },
              },
            },
          })
        : [];
    const fileToPostMap = new Map(
      visualMedias.map((vm) => {
        const isLiveRecord = !!vm.post?.liveStream;
        return [
          vm.fileName,
          {
            postId: vm.postId,
            postType: isLiveRecord ? 'LIVE' : vm.post?.postType ?? null,
          },
        ];
      }),
    );

    return NextResponse.json({
      videos: videos.map((video) => {
        const postInfo = fileToPostMap.get(video.originalFile);
        return {
          id: video.id,
          // Only a real match — never fabricate a postId. A Video row can exist
          // without a matching Post (e.g. a library import run without
          // --with-posts), and a Video's own id is not a Post id: sending it as
          // one used to send viewers to an unrelated (or nonexistent) post.
          postId: postInfo?.postId ?? null,
          postType: postInfo?.postType ?? 'VIDEO',
          title: video.title,
          description: video.description,
          thumbnail: fileNameToUrl(video.thumbnail),
          videoUrl: fileNameToUrl(video.originalFile),
          videoFileName: video.originalFile,
          duration: video.duration,
          aspectRatio: video.aspectRatio,
          width: video.width,
          height: video.height,
          visibility: video.visibility,
          status: video.status,
          createdAt: video.createdAt,
          ...resolveVideoPolicy(video, viewerIsAdult),
          stats: {
            views: video.stats?.views || 0,
            likes: video.stats?.likes || 0,
          },
        };
      }),
    });
  } catch (error) {
    console.error('Error fetching channel videos:', error);
    return NextResponse.json({ error: 'Failed to fetch videos' }, { status: 500 });
  }
}
