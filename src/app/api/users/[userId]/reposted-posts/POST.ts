/**
 * POST /api/users/:userId/reposted-posts
 * - Allows an authenticated user to plain-repost a post (no caption). A repost
 *   is a `Post` row (`repostOfId` set to the original) that shows up in the
 *   reposter's feed/profile. To comment on a post, create a quote via
 *   POST /api/posts with `quoteOfId` instead.
 *
 * JSON body: {
 *  postId: number
 * }
 */

import { getServerUser } from '@/lib/getServerUser';
import { rejectIfSanctioned } from '@/lib/moderation/enforcement.service';
import { resolveOriginalPostId } from '@/lib/posts/resolveOriginalPostId';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { Prisma } from '@prisma/client';
import { redisCache } from '@/lib/redis/redisCache';
import { areUsersBlocked } from '@/lib/user-blocks';
import { shouldCreateContentNotification } from '@/lib/notification-preferences';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(request: Request, props: { params: Promise<{ userId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || params.userId !== user.id) return NextResponse.json({}, { status: 401 });
  const blocked = await rejectIfSanctioned(user.id);
  if (blocked) return blocked;
  const userId = user.id;

  let body: { postId?: unknown };
  try {
    body = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }
  const requestedId = typeof body.postId === 'number' ? body.postId : Number.NaN;
  if (!Number.isInteger(requestedId) || requestedId <= 0) {
    return NextResponse.json({ error: 'Invalid postId' }, { status: 400 });
  }
  // Always repost the original, even when handed a repost or a repost-with-text card
  const postId = await resolveOriginalPostId(requestedId);
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: {
      userId: true,
      allowComment: true,
      allowShare: true,
      allowRepost: true,
      visibility: true,
      repostOfId: true,
    },
  });
  if (!post || (await areUsersBlocked(userId, post.userId))) {
    return NextResponse.json(null, { status: 404 });
  }

  // The post owner cannot repost their own post
  if (post.userId === userId) {
    return NextResponse.json({}, { status: 403 });
  }

  if (!post.allowRepost) {
    return NextResponse.json({}, { status: 403 });
  }

  // Reposting is only allowed on PUBLIC posts, to avoid a repost (which is
  // always PUBLIC) leaking a followers-only/private original to viewers who
  // couldn't otherwise see it.
  if (post.visibility !== 'PUBLIC') {
    return NextResponse.json({}, { status: 403 });
  }

  // Resolve the canonical original: reposting a repost points at the true
  // original rather than chaining reposts-of-reposts. The reshare mirrors
  // the canonical original's allowComment/allowShare/allowRepost — if the
  // original author turned comments off, a reshare of it shouldn't reopen
  // them.
  let originalId = postId;
  let originalOwnerId = post.userId;
  let canonical: { allowComment: boolean; allowShare: boolean; allowRepost: boolean } = post;
  if (post.repostOfId) {
    const original = await prisma.post.findUnique({
      where: { id: post.repostOfId },
      select: { userId: true, allowComment: true, allowShare: true, allowRepost: true, visibility: true },
    });
    if (!original || (await areUsersBlocked(userId, original.userId))) {
      return NextResponse.json(null, { status: 404 });
    }
    if (original.userId === userId) return NextResponse.json({}, { status: 403 });
    if (!original.allowRepost || original.visibility !== 'PUBLIC') return NextResponse.json({}, { status: 403 });
    originalId = post.repostOfId;
    originalOwnerId = original.userId;
    canonical = original;
  }

  // Check first if the post is already reposted
  const existingRepost = await prisma.post.findFirst({
    where: {
      userId,
      repostOfId: originalId,
    },
    select: { id: true },
  });

  if (existingRepost) {
    // Post is already reposted, return 409 Conflict
    return NextResponse.json({}, { status: 409 });
  }

  // Repost the post. The reshare is a first-class post with its own
  // engagement, mirroring whatever the canonical original allows.
  let repost;
  try {
    repost = await prisma.post.create({
      data: {
        userId,
        repostOfId: originalId,
        visibility: 'PUBLIC',
        allowComment: canonical.allowComment,
        allowShare: canonical.allowShare,
        allowRepost: canonical.allowRepost,
      },
    });
  } catch (e) {
    // Concurrent double-submit hit the @@unique([userId, repostOfId]) constraint
    if (e instanceof Prisma.PrismaClientKnownRequestError && e.code === 'P2002') {
      return NextResponse.json({}, { status: 409 });
    }
    throw e;
  }
  await recordUserActivation(userId, 'post_published', repost.createdAt);

  // Record a 'POST_REPOST' activity
  if (await shouldCreateContentNotification({ sourceUserId: userId, targetUserId: originalOwnerId })) {
    await prisma.activity.create({
      data: {
        type: 'POST_REPOST',
        sourceId: repost.id,
        sourceUserId: userId,
        targetId: originalId,
        targetUserId: originalOwnerId,
      },
    });
  }

  // Invalidate Redis cache
  try {
    await redisCache.del(`post:v4:${originalId}`);
  } catch (cacheError) {
    console.warn('Failed to delete Redis cache:', cacheError);
  }

  // The new repost's id lets the client add its card to the feed without a refetch
  return NextResponse.json({ id: repost.id });
}
