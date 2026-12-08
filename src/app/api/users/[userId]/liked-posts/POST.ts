/**
 * POST /api/users/:userId/liked-posts
 * - Allows an authenticated user to add a post to
 * their liked posts.
 *
 * JSON body: {
 *  postId: string
 * }
 */

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { redisCache } from '@/lib/redis/redisCache';
import { areUsersBlocked } from '@/lib/user-blocks';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || params.userId !== user.id) return NextResponse.json({}, { status: 401 });
  const userId = user.id;

  const { postId } = await request.json();
  const postOwner = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
  if (!postOwner || (await areUsersBlocked(userId, postOwner.userId))) {
    return NextResponse.json(null, { status: 404 });
  }

  // Check first if the post is already liked
  const isLiked = await prisma.postLike.count({
    where: {
      userId,
      postId,
    },
  });

  if (isLiked) {
    // Post is already liked, return 409 Conflict
    return NextResponse.json({}, { status: 409 });
  }

  // Like the post
  const res = await prisma.postLike.create({
    data: {
      userId,
      postId,
    },
  });
  await recordUserActivation(userId, 'like_added', res.createdAt);

  // Record a 'POST_LIKE' activity
  if (
    postOwner &&
    (await shouldCreateContentNotification({
      sourceUserId: userId,
      targetUserId: postOwner.userId,
    }))
  ) {
    await prisma.activity.create({
      data: {
        type: 'POST_LIKE',
        sourceId: res.id,
        sourceUserId: userId,
        targetId: postId,
        targetUserId: postOwner?.userId,
      },
    });
  }

  // Invalidate Redis cache
  try {
    await redisCache.del(`post:v4:${postId}`);
  } catch (cacheError) {
    console.warn('Failed to delete Redis cache:', cacheError);
  }

  return NextResponse.json({});
}
