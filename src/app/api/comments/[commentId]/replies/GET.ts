/**
 * GET /api/comments/:commentId/replies
 * - Returns the replies of a comment specified by the
 * :commentId parameter.
 */
import { getServerUser } from '@/lib/getServerUser';
import { includeToComment } from '@/lib/prisma/includeToComment';
import prisma from '@/lib/prisma/prisma';
import { toGetComment } from '@/lib/prisma/toGetComment';
import { NextResponse } from 'next/server';
import { FindCommentResult } from '@/types/definitions';
import { areUsersBlocked, visibleUserWhere } from '@/lib/user-blocks';
import { isPostPubliclyVisible } from '@/lib/postVisibility';
import { ModerationStatus } from '@prisma/client';

export async function GET(request: Request, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  /**
   * The `userId` will only be used to check whether the user
   * requesting the comments has liked them or not.
   */
  const [user] = await getServerUser();
  const userId = user?.id;
  const commentId = parseInt(params.commentId, 10);
  const parent = await prisma.comment.findUnique({
    where: { id: commentId },
    select: { userId: true, postId: true, moderationStatus: true, post: { select: { userId: true } } },
  });
  // Replies under a moderated comment or post are hidden with it (checklist item 2).
  if (!parent || parent.moderationStatus !== ModerationStatus.ACTIVE || !(await isPostPubliclyVisible(parent.postId))) {
    return NextResponse.json(null, { status: 404 });
  }
  if (
    userId &&
    ((await areUsersBlocked(userId, parent.userId)) || (await areUsersBlocked(userId, parent.post.userId)))
  ) {
    return NextResponse.json(null, { status: 404 });
  }

  const res: FindCommentResult[] = await prisma.comment.findMany({
    where: {
      parentId: commentId,
      moderationStatus: ModerationStatus.ACTIVE,
      user: visibleUserWhere(userId),
    },
    include: includeToComment(userId),
    orderBy: {
      id: 'asc',
    },
  });

  const repliesPromises = res.map(toGetComment);
  const replies = await Promise.all(repliesPromises);

  return NextResponse.json(replies);
}
