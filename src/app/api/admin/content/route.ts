import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

// Posts and comments have no title column; use the start of their text instead.
function snippet(text: string | null | undefined, max = 80): string | null {
  const clean = text?.replace(/\s+/g, ' ').trim();
  if (!clean) return null;
  return clean.length > max ? `${clean.slice(0, max)}…` : clean;
}

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'content.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const contentType = searchParams.get('type') || 'all'; // all, post, video, comment, channel
    const query = searchParams.get('search') || searchParams.get('query') || '';
    const status = searchParams.get('status') || null;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    let items: any[] = [];
    let totalCount = 0;

    if (contentType === 'video' || contentType === 'all') {
      const videoWhere: any = {};
      if (status) videoWhere.moderationStatus = status;
      if (query.trim()) {
        videoWhere.OR = [
          { title: { contains: query, mode: 'insensitive' } },
          { description: { contains: query, mode: 'insensitive' } },
        ];
      }

      const [videos, vCount] = await Promise.all([
        prisma.video.findMany({
          where: videoWhere,
          include: {
            uploader: { select: { id: true, username: true, name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip: contentType === 'video' ? skip : 0,
          take: contentType === 'video' ? limit : 10,
        }),
        prisma.video.count({ where: videoWhere }),
      ]);

      const formattedVideos = videos.map((v) => ({
        ...v,
        // BigInt is not JSON-serializable and would 500 the whole response.
        fileSize: v.fileSize?.toString() ?? null,
        content: v.description,
        author: v.uploader,
        contentType: 'video',
      }));

      if (contentType === 'video') {
        items = formattedVideos;
        totalCount = vCount;
      } else {
        items.push(...formattedVideos);
        totalCount += vCount;
      }
    }

    if (contentType === 'post' || contentType === 'all') {
      const postWhere: any = {};
      if (status) postWhere.moderationStatus = status;
      if (query.trim()) {
        postWhere.content = { contains: query, mode: 'insensitive' };
      }

      const [posts, pCount] = await Promise.all([
        prisma.post.findMany({
          where: postWhere,
          include: {
            user: { select: { id: true, username: true, name: true, email: true } },
            visualMedia: true,
          },
          orderBy: { createdAt: 'desc' },
          skip: contentType === 'post' ? skip : 0,
          take: contentType === 'post' ? limit : 10,
        }),
        prisma.post.count({ where: postWhere }),
      ]);

      const formattedPosts = posts.map((p) => ({
        ...p,
        title: snippet(p.content) || (p.visualMedia.length ? `Media post (${p.visualMedia.length})` : null),
        // The title already shows the post text; use the second line for the description.
        content: p.description,
        author: p.user,
        contentType: 'post',
      }));

      if (contentType === 'post') {
        items = formattedPosts;
        totalCount = pCount;
      } else {
        items.push(...formattedPosts);
        totalCount += pCount;
      }
    }

    if (contentType === 'comment') {
      const commentWhere: any = {};
      if (status) commentWhere.moderationStatus = status;
      if (query.trim()) {
        commentWhere.content = { contains: query, mode: 'insensitive' };
      }

      const [comments, cCount] = await Promise.all([
        prisma.comment.findMany({
          where: commentWhere,
          include: {
            user: { select: { id: true, username: true, name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.comment.count({ where: commentWhere }),
      ]);

      items = comments.map((c) => ({ ...c, title: snippet(c.content), content: null, author: c.user, contentType: 'comment' }));
      totalCount = cCount;
    }

    if (contentType === 'channel') {
      const channelWhere: any = {};
      if (status) channelWhere.moderationStatus = status;
      if (query.trim()) {
        channelWhere.name = { contains: query, mode: 'insensitive' };
      }

      const [channels, chCount] = await Promise.all([
        prisma.channel.findMany({
          where: channelWhere,
          include: {
            owner: { select: { id: true, username: true, name: true, email: true } },
          },
          orderBy: { createdAt: 'desc' },
          skip,
          take: limit,
        }),
        prisma.channel.count({ where: channelWhere }),
      ]);

      items = channels.map((ch) => ({ ...ch, title: ch.name, content: ch.about, author: ch.owner, contentType: 'channel' }));
      totalCount = chCount;
    }

    return NextResponse.json({
      items,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to search content', details: error.message }, { status: 500 });
  }
}
