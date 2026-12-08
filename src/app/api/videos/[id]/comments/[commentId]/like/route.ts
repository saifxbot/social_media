import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';
import { areUsersBlocked } from '@/lib/user-blocks';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(req: Request, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  const userId = user.id;

  const comment = await prisma.videoComment.findUnique({
    where: { id: Number(params.commentId) },
    select: { userId: true },
  });
  if (!comment || (await areUsersBlocked(userId, comment.userId))) {
    return NextResponse.json({ error: 'Comment not found' }, { status: 404 });
  }

  const like = await prisma.videoCommentLike.create({
    data: {
      commentId: Number(params.commentId),
      userId: user.id,
    },
  });
  await recordUserActivation(userId, 'like_added', like.createdAt);

  return NextResponse.json({ success: true });
}

export async function DELETE(req: Request, props: { params: Promise<{ commentId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });

  await prisma.videoCommentLike.delete({
    where: {
      commentId_userId: {
        commentId: Number(params.commentId),
        userId: user.id,
      },
    },
  });

  return NextResponse.json({ success: true });
}

