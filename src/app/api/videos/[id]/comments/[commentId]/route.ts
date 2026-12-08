import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { getServerUser } from '@/lib/getServerUser';

export async function DELETE(req: Request, props: { params: Promise<{ id: string; commentId: string }> }) {
  const params = await props.params;
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const commentId = Number(params.commentId);
  const videoId = Number(params.id);
  if (!Number.isInteger(commentId) || !Number.isInteger(videoId)) {
    return NextResponse.json({ error: 'Invalid comment id' }, { status: 400 });
  }

  // The comment author or the video's uploader can delete a comment.
  // deleteMany so a missing or someone else's comment returns 404 instead of throwing.
  const { count } = await prisma.videoComment.deleteMany({
    where: {
      id: commentId,
      videoId,
      OR: [{ userId: user.id }, { video: { uploaderId: user.id } }],
    },
  });
  if (count === 0) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });

  return NextResponse.json({ success: true });
}
