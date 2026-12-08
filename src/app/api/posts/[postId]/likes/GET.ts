/**
 * GET /api/posts/:postId/likes
 * - Returns the users who liked a post, respecting the same visibility/blocking rules as the post itself.
 */
import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { getServerUser } from '@/lib/getServerUser';
import { canViewPost, getMutualFollowIds } from '@/lib/postVisibility';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import type { PostLiker, PostLikersResponse } from '@/lib/postLikers';

export async function GET(request: NextRequest, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  try {
    const postId = parseInt(params.postId, 10);
    if (Number.isNaN(postId)) return NextResponse.json({ error: 'Invalid post id' }, { status: 400 });

    const [user] = await getServerUser();
    const viewerId = user?.id;

    const post = await prisma.post.findUnique({
      where: { id: postId },
      select: { visibility: true, userId: true },
    });
    if (!post) return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    if (viewerId && (await areUsersBlocked(viewerId, post.userId))) {
      return NextResponse.json({ error: 'Post not found' }, { status: 404 });
    }
    if (post.visibility !== 'PUBLIC') {
      const mutualFollowIds = await getMutualFollowIds(viewerId);
      if (!canViewPost({ post, viewerId, mutualFollowIds })) {
        return NextResponse.json({ error: 'Post not found' }, { status: 404 });
      }
    }

    const { searchParams } = new URL(request.url);
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(50, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const where = {
      postId,
      user: {
        name: { not: null },
        username: { not: null },
        ...visibleUserWhere(viewerId),
      },
    };

    const [likes, total] = await Promise.all([
      prisma.postLike.findMany({
        where,
        orderBy: { createdAt: 'desc' as const },
        skip,
        take: limit,
        include: {
          user: { select: { id: true, name: true, username: true, profilePhoto: true } },
        },
      }),
      prisma.postLike.count({ where }),
    ]);

    const likers: PostLiker[] = likes.map((like) => ({
      userId: like.user.id,
      name: like.user.name!,
      username: like.user.username!,
      profilePhoto: fileNameToUrl(like.user.profilePhoto),
      likedAt: like.createdAt.toISOString(),
    }));

    return NextResponse.json<PostLikersResponse>({ likers, total, page, limit });
  } catch (error) {
    console.error('[GET /api/posts/[postId]/likes]', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
