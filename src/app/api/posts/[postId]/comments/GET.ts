/**
 * GET /api/posts/:postId/comments
 * - Returns the comments of a post specified by the postId provided.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { FindCommentResult, GetComment } from '@/types/definitions';
import { getServerUser } from '@/lib/getServerUser';
import { includeToComment } from '@/lib/prisma/includeToComment';
import { toGetComment } from '@/lib/prisma/toGetComment';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import { isPostPubliclyVisible } from '@/lib/postVisibility';
import { ModerationStatus } from '@prisma/client';

export async function GET(request: Request, props: { params: Promise<{ postId: string }> }) {
  const params = await props.params;
  /**
   * The `userId` will only be used to check whether the user
   * requesting the comments has liked them or not.
   */
  const [user] = await getServerUser();
  const userId = user?.id;
  const postId = parseInt(params.postId, 10);
  // A moderated post's comments are as hidden as the post itself (checklist item 2).
  if (!(await isPostPubliclyVisible(postId))) {
    return NextResponse.json(null, { status: 404 });
  }
  if (userId) {
    const post = await prisma.post.findUnique({ where: { id: postId }, select: { userId: true } });
    if (!post || (await areUsersBlocked(userId, post.userId))) {
      return NextResponse.json(null, { status: 404 });
    }
  }

  const res: FindCommentResult[] = await prisma.comment.findMany({
    where: {
      postId,
      parentId: null,
      moderationStatus: ModerationStatus.ACTIVE,
      user: visibleUserWhere(userId),
    },
    include: includeToComment(userId),
    orderBy: {
      id: 'asc',
    },
  });

  const commentsPromises = res.map(toGetComment);
  const comments = await Promise.all(commentsPromises);

  return NextResponse.json<GetComment[]>(comments);
}
