/**
 * DELETE /api/users/:userId/reposted-posts/:postId
 * - Allows an authenticated user to remove their repost of a post.
 *   `:postId` is always the original post's id — the viewer's own
 *   repost `Post` row is looked up and deleted server-side.
 */

import { getServerUser } from '@/lib/getServerUser';
import { resolveOriginalPostId } from '@/lib/posts/resolveOriginalPostId';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { redisCache } from '@/lib/redis/redisCache';

export async function DELETE(request: Request, props: { params: Promise<{ userId: string; postId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user || params.userId !== user.id) return NextResponse.json({}, { status: 401 });

  let postId = parseInt(params.postId, 10);
  if (!Number.isInteger(postId) || postId <= 0) {
    return NextResponse.json({ error: 'Invalid postId' }, { status: 400 });
  }

  // Tolerate being handed a repost card's id: undo always targets the original.
  postId = await resolveOriginalPostId(postId);

  const repost = await prisma.post.findFirst({
    where: {
      userId: user.id,
      repostOfId: postId,
    },
    select: { id: true },
  });

  if (!repost) {
    // If the post is NOT reposted, return 409 Conflict
    return NextResponse.json({}, { status: 409 });
  }

  await prisma.$transaction([
    prisma.post.delete({ where: { id: repost.id } }),
    prisma.activity.deleteMany({
      where: {
        type: { in: ['POST_REPOST', 'POST_MENTION'] },
        sourceUserId: user.id,
        sourceId: repost.id,
      },
    }),
  ]);

  // Invalidate Redis cache
  try {
    await redisCache.del(`post:v4:${postId}`);
  } catch (cacheError) {
    console.warn('Failed to delete Redis cache:', cacheError);
  }

  // The removed repost's id lets the client drop its card from the feed without a refetch
  return NextResponse.json({ id: repost.id });
}
