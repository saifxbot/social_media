import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import prisma from '@/lib/prisma/prisma';
import { getMutualFollowIds, postVisibilityWhere } from '@/lib/postVisibility';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { PostType } from '@prisma/client';
import { areUsersBlocked } from '@/lib/user-blocks';

export async function GET(request: NextRequest, props: { params: Promise<{ handle: string }> }) {
  const params = await props.params;
  try {
    const viewerId = await getUserId(request);
    const { handle } = params;

    const { searchParams } = new URL(request.url);
    const typeParam = searchParams.get('type')?.trim().toUpperCase() || undefined;
    const search = searchParams.get('search')?.trim() || undefined;

    const channel = await prisma.channel.findUnique({
      where: { handle },
      select: { ownerId: true, moderationStatus: true },
    });

    if (!channel) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    if (viewerId && (await areUsersBlocked(viewerId, channel.ownerId))) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }

    const isOwner = viewerId === channel.ownerId;

    if (channel.moderationStatus !== 'ACTIVE' && !isOwner) {
      return NextResponse.json({ error: 'Channel not found' }, { status: 404 });
    }
    const mutualFollowIds = await getMutualFollowIds(viewerId ?? undefined);

    // Build postType filter
    const validPostTypes = Object.values(PostType) as string[];
    const postTypeFilter =
      typeParam && validPostTypes.includes(typeParam)
        ? typeParam === 'VIDEO'
          ? { postType: 'VIDEO' as const, liveStream: null }
          : typeParam === 'LIVE'
          ? { liveStream: { isNot: null } }
          : { postType: typeParam as PostType }
        : {};

    const posts = await prisma.post.findMany({
      where: {
        AND: [
          { userId: channel.ownerId, moderationStatus: 'ACTIVE' },
          postTypeFilter,
          // If owner, show all visibilities; otherwise respect visibility rules
          ...(isOwner ? [] : [postVisibilityWhere({ viewerId: viewerId ?? undefined, mutualFollowIds })]),
          ...(search
            ? [
                {
                  OR: [
                    { content: { contains: search, mode: 'insensitive' as const } },
                    { description: { contains: search, mode: 'insensitive' as const } },
                  ],
                },
              ]
            : []),
        ],
      },
      select: {
        id: true,
        content: true,
        description: true,
        postType: true,
        visibility: true,
        createdAt: true,
        visualMedia: { select: { id: true, fileName: true, type: true } },
        postLikes: viewerId ? { select: { id: true }, where: { userId: viewerId } } : false,
        _count: { select: { postLikes: true, comments: true } },
      },
      orderBy: { createdAt: 'desc' },
      take: 50,
    });

    // Fetch corresponding video stats for posts that have VIDEO media
    const videoFileNames = posts.flatMap((p) => p.visualMedia.filter((m) => m.type === 'VIDEO').map((m) => m.fileName));

    const videos =
      videoFileNames.length > 0
        ? await prisma.video.findMany({
            where: { originalFile: { in: videoFileNames } },
            select: {
              originalFile: true,
              thumbnail: true,
              duration: true,
              aspectRatio: true,
              width: true,
              height: true,
              stats: { select: { views: true, likes: true, comments: true } },
            },
          })
        : [];

    const fileToVideoMap = new Map(videos.map((v) => [v.originalFile, v]));

    return NextResponse.json({
      posts: posts.map((p) => {
        const firstVideoMedia = p.visualMedia.find((m) => m.type === 'VIDEO');
        const videoData = firstVideoMedia ? fileToVideoMap.get(firstVideoMedia.fileName) : null;
        const firstMedia = p.visualMedia[0];

        // Determine thumbnail: prefer video thumbnail, fall back to first media
        let thumbnail: string | null = null;
        if (videoData?.thumbnail) {
          thumbnail = fileNameToUrl(videoData.thumbnail);
        } else if (firstMedia && firstMedia.type !== 'VIDEO') {
          thumbnail = fileNameToUrl(firstMedia.fileName) ?? '';
        }

        return {
          id: p.id,
          content: p.content,
          description: p.description,
          postType: p.postType,
          visibility: p.visibility,
          createdAt: p.createdAt,
          thumbnail,
          videoUrl: firstVideoMedia ? fileNameToUrl(firstVideoMedia.fileName) : null,
          duration: videoData?.duration ?? null,
          views: videoData?.stats?.views ?? 0,
          likes: p._count.postLikes,
          comments: p._count.comments,
          isLiked: Array.isArray(p.postLikes) ? p.postLikes.length > 0 : false,
          mediaCount: p.visualMedia.length,
          hasVideo: p.visualMedia.some((m) => m.type === 'VIDEO'),
        };
      }),
    });
  } catch (error) {
    console.error('Error fetching channel posts:', error);
    return NextResponse.json({ error: 'Failed to fetch posts' }, { status: 500 });
  }
}
