import { getServerUser } from '@/lib/getServerUser';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { includeToUser } from '@/lib/prisma/includeToUser';
import prisma from '@/lib/prisma/prisma';
import { searchUser } from '@/lib/prisma/searchUser';
import { selectPost } from '@/lib/prisma/selectPost';
import { toGetPosts } from '@/lib/prisma/toGetPost';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { NextResponse } from 'next/server';
import { FindUserResult, GetPost, GetUser } from '@/types/definitions';
import { Prisma, VisualMediaType } from '@prisma/client';
import { visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';
import { isViewerAdult, resolveVideoPolicy, videoAgeWhere } from '@/lib/moderation/videoPolicy';
import { videoQualityLabel } from '@/lib/videoQuality';

// --------------- Search filter helpers ---------------
function buildDurationWhere(videoType: string, durationFilter: string): { lt?: number; gte?: number } | undefined {
  const d: { lt?: number; gte?: number } = {};
  if (videoType === 'short') d.lt = 60;
  if (videoType === 'long') d.gte = 60;
  if (durationFilter === 'short') d.lt = d.lt !== undefined ? Math.min(d.lt, 240) : 240;
  if (durationFilter === 'medium') {
    d.gte = d.gte !== undefined ? Math.max(d.gte, 240) : 240;
    d.lt = d.lt !== undefined ? Math.min(d.lt, 1200) : 1200;
  }
  if (durationFilter === 'long') d.gte = d.gte !== undefined ? Math.max(d.gte, 1200) : 1200;
  return Object.keys(d).length > 0 ? d : undefined;
}

function buildUploadDateFilter(uploadDate: string): { gte: Date } | undefined {
  const now = new Date();
  if (uploadDate === 'today') return { gte: new Date(now.getFullYear(), now.getMonth(), now.getDate()) };
  if (uploadDate === 'week') {
    const d = new Date(now);
    d.setDate(d.getDate() - 7);
    return { gte: d };
  }
  if (uploadDate === 'month') {
    const d = new Date(now);
    d.setMonth(d.getMonth() - 1);
    return { gte: d };
  }
  if (uploadDate === 'year') {
    const d = new Date(now);
    d.setFullYear(d.getFullYear() - 1);
    return { gte: d };
  }
  return undefined;
}
// ---------------------------------------------------

export async function GET(request: Request) {
  try {
    const [user] = await getServerUser();
    if (!user) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const visiblePeerWhere: Prisma.UserWhereInput = {
      AND: [visibleUserWhere(user.id), await genderVisibilityWhere(user.id)],
    };

    const { searchParams } = new URL(request.url);
    const search = searchParams.get('q')?.trim() || '';
    const type = searchParams.get('type') || 'all';
    const limit = parseInt(searchParams.get('limit') || '10', 10);
    const cursor = parseInt(searchParams.get('cursor') || '0', 10);
    const offset = parseInt(searchParams.get('offset') || '0', 10);

    const cursorObj = cursor ? { id: cursor } : undefined;

    if (type === 'all') {
      // 1. Fetch top 3 matching channels
      const dbChannels = await prisma.channel.findMany({
        where: {
          moderationStatus: 'ACTIVE',
          owner: visiblePeerWhere,
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { about: { contains: search, mode: 'insensitive' } },
            { handle: { contains: search, mode: 'insensitive' } },
          ],
        },
        include: {
          owner: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
            },
          },
          _count: {
            select: { subscribers: true, videos: true },
          },
          subscribers: {
            where: { userId: user.id },
            select: { userId: true },
          },
        },
        orderBy: { subscribers: { _count: 'desc' } },
        take: 3,
      });

      const channels = dbChannels.map((c) => ({
        id: c.id,
        name: c.name,
        handle: c.handle,
        about: c.about,
        category: c.category,
        avatar: c.avatar,
        banner: c.banner,
        owner: c.owner,
        subscriberCount: c._count.subscribers,
        videoCount: c._count.videos,
        isSubscribedByMe: c.subscribers?.length > 0,
        createdAt: c.createdAt,
      }));

      // 2. Fetch top 3 matching people (users)
      const dbUsers: FindUserResult[] = await prisma.user.findMany({
        where: {
          ...visiblePeerWhere,
          ...(search && searchUser(search)),
          id: { not: user.id },
          name: { not: null },
          username: { not: null },
          moderationStatus: { in: ['ACTIVE', 'WARNED'] },
        },
        include: includeToUser(user.id),
        take: 3,
      });
      const people = dbUsers.map(toGetUser);

      // 3. Fetch top 4 matching videos (posts with video media)
      const dbVideos = await prisma.post.findMany({
        where: {
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          visualMedia: {
            some: {
              type: VisualMediaType.VIDEO,
            },
          },
          user: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visiblePeerWhere },
          ...(search && {
            OR: [
              { content: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
        select: selectPost(user.id),
        orderBy: { createdAt: 'desc' },
        take: 4,
      });
      const videos = await toGetPosts(dbVideos);

      // 4. Fetch top 4 matching posts (any post)
      const dbPosts = await prisma.post.findMany({
        where: {
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          user: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visiblePeerWhere },
          ...(search && {
            OR: [
              { content: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
        select: selectPost(user.id),
        orderBy: { createdAt: 'desc' },
        take: 4,
      });
      const posts = await toGetPosts(dbPosts);

      return NextResponse.json({
        channels,
        people,
        videos,
        posts,
      });
    }

    if (type === 'videos') {
      const videoType = searchParams.get('videoType') || 'all';
      const durationFilter = searchParams.get('duration') || 'any';
      const uploadDate = searchParams.get('uploadDate') || 'any';
      const sort = searchParams.get('sort') || 'recent';

      const durationWhere = buildDurationWhere(videoType, durationFilter);
      const createdAtFilter = buildUploadDateFilter(uploadDate);
      // A viewer known to be under 18 isn't shown age-restricted videos.
      const viewerIsAdult = await isViewerAdult(user.id);

      const videoWhere: Prisma.VideoWhereInput = {
        status: 'READY',
        visibility: 'PUBLIC',
        moderationStatus: 'ACTIVE',
        ...videoAgeWhere(viewerIsAdult),
        uploader: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visiblePeerWhere },
        OR: [{ channelId: null }, { channel: { moderationStatus: 'ACTIVE' } }],
        ...(search && {
          AND: [
            {
              OR: [
                { title: { contains: search, mode: 'insensitive' } },
                { description: { contains: search, mode: 'insensitive' } },
              ],
            },
          ],
        }),
        ...(durationWhere && { duration: durationWhere }),
        ...(createdAtFilter && { createdAt: createdAtFilter }),
      };
      const videoOrderBy: Prisma.VideoOrderByWithRelationInput =
        sort === 'liked' ? { stats: { likes: 'desc' } } : { createdAt: 'desc' };

      const dbVideos = await prisma.video.findMany({
        where: videoWhere,
        include: {
          uploader: { select: { id: true, name: true, username: true, profilePhoto: true } },
          channel: {
            select: {
              id: true,
              name: true,
              handle: true,
              avatar: true,
              _count: { select: { subscribers: true } },
              subscribers: { where: { userId: user.id }, select: { userId: true } },
            },
          },
          stats: true,
          likes: { where: { userId: user.id }, select: { userId: true } },
          watchLaters: { where: { userId: user.id }, select: { userId: true } },
          transcodes: { select: { quality: true, filePath: true } },
          _count: { select: { likes: true, comments: true } },
        },
        orderBy: videoOrderBy,
        take: limit + 1,
        ...(cursorObj && { cursor: cursorObj, skip: 1 }),
      });

      const hasMore = dbVideos.length > limit;
      const videoItems = dbVideos.slice(0, limit);

      const formattedVideos = videoItems.map((video) => {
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

        return {
          id: video.id,
          postId: null as number | null,
          title: video.title,
          description: video.description,
          thumbnail: fileNameToUrl(video.thumbnail),
          ...resolveVideoPolicy(video, viewerIsAdult),
          duration: video.duration,
          createdAt: video.createdAt,
          url: filePath ? fileNameToUrl(filePath) ?? '' : '',
          sources: sources.length > 0 ? sources : undefined,
          category: video.category,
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
                avatar: video.channel.avatar ?? '',
                subscriberCount: video.channel._count.subscribers,
                isSubscribedByMe: video.channel.subscribers.length > 0,
              }
            : null,
          stats: {
            views: video.stats?.views ?? 0,
            comments: video._count.comments,
          },
          videoLikes: video.stats?.likes ?? video._count.likes,
          likedByMe: video.likes.length > 0,
          isInWatchLater: video.watchLaters.length > 0,
        };
      });

      const nextCursor = hasMore ? videoItems[videoItems.length - 1].id : null;
      return NextResponse.json({ items: formattedVideos, nextCursor });
    }

    if (type === 'images') {
      const dbImages = await prisma.post.findMany({
        where: {
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          visualMedia: {
            some: {
              type: VisualMediaType.PHOTO,
            },
          },
          user: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visiblePeerWhere },
          ...(search && {
            OR: [
              { content: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
        select: selectPost(user.id),
        orderBy: { createdAt: 'desc' },
        take: limit + 1,
        ...(cursorObj && {
          cursor: cursorObj,
          skip: 1,
        }),
      });

      const hasMore = dbImages.length > limit;
      const items = dbImages.slice(0, limit);
      const images = await toGetPosts(items);
      const nextCursor = hasMore ? items[items.length - 1].id : null;

      return NextResponse.json({
        items: images,
        nextCursor,
      });
    }

    if (type === 'posts') {
      const dbPosts = await prisma.post.findMany({
        where: {
          visibility: 'PUBLIC',
          moderationStatus: 'ACTIVE',
          user: { moderationStatus: { in: ['ACTIVE', 'WARNED'] }, ...visiblePeerWhere },
          ...(search && {
            OR: [
              { content: { contains: search, mode: 'insensitive' } },
              { description: { contains: search, mode: 'insensitive' } },
            ],
          }),
        },
        select: selectPost(user.id),
        orderBy: { createdAt: 'desc' },
        take: limit + 1,
        ...(cursorObj && {
          cursor: cursorObj,
          skip: 1,
        }),
      });

      const hasMore = dbPosts.length > limit;
      const items = dbPosts.slice(0, limit);
      const posts = await toGetPosts(items);
      const nextCursor = hasMore ? items[items.length - 1].id : null;

      return NextResponse.json({
        items: posts,
        nextCursor,
      });
    }

    if (type === 'people') {
      // Fetch matching channels and users
      const dbChannels = await prisma.channel.findMany({
        where: {
          moderationStatus: 'ACTIVE',
          owner: visiblePeerWhere,
          OR: [
            { name: { contains: search, mode: 'insensitive' } },
            { about: { contains: search, mode: 'insensitive' } },
            { handle: { contains: search, mode: 'insensitive' } },
          ],
        },
        include: {
          owner: {
            select: {
              id: true,
              name: true,
              username: true,
              image: true,
            },
          },
          _count: {
            select: { subscribers: true, videos: true },
          },
          subscribers: {
            where: { userId: user.id },
            select: { userId: true },
          },
        },
        orderBy: { subscribers: { _count: 'desc' } },
        take: limit,
        skip: offset,
      });

      const channels = dbChannels.map((c) => ({
        id: c.id,
        name: c.name,
        handle: c.handle,
        about: c.about,
        category: c.category,
        avatar: c.avatar,
        banner: c.banner,
        owner: c.owner,
        subscriberCount: c._count.subscribers,
        videoCount: c._count.videos,
        isSubscribedByMe: c.subscribers?.length > 0,
        createdAt: c.createdAt,
      }));

      const dbUsers: FindUserResult[] = await prisma.user.findMany({
        where: {
          ...visiblePeerWhere,
          ...(search && searchUser(search)),
          id: { not: user.id },
          name: { not: null },
          username: { not: null },
          moderationStatus: { in: ['ACTIVE', 'WARNED'] },
        },
        include: includeToUser(user.id),
        take: limit,
        skip: offset,
      });
      const people = dbUsers.map(toGetUser);

      return NextResponse.json({
        channels,
        people,
      });
    }

    return NextResponse.json({ error: 'Invalid search type' }, { status: 400 });
  } catch (error) {
    console.error('Error performing search:', error);
    return NextResponse.json({ error: 'Internal Server Error' }, { status: 500 });
  }
}
