import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { areUsersBlocked } from '@/lib/user-blocks';
import { recordUserActivation } from '@/lib/analytics/record-user-activation';

export async function POST(req: Request, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const videoId = Number(params.id);

  if (!Number.isInteger(videoId)) {
    return NextResponse.json({ error: 'Invalid video id' }, { status: 400 });
  }

  const [user] = await getServerUser();
  const userId = user?.id;

  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    select: { id: true, uploaderId: true },
  });

  if (!video || (await areUsersBlocked(userId, video.uploaderId))) {
    return NextResponse.json({ error: 'Video not found' }, { status: 404 });
  }

  try {
    const result = await prisma.$transaction(async (tx) => {
      const existingLike = await tx.videoLike.findUnique({
        where: {
          videoId_userId: {
            videoId,
            userId,
          },
        },
      });

      if (existingLike) {
        // UNLIKE
        await tx.videoLike.delete({
          where: { id: existingLike.id },
        });

        await tx.videoStats.update({
          where: { videoId },
          data: {
            likes: { decrement: 1 },
          },
        });

        return { likedByMe: false };
      }

      // LIKE
      await tx.videoLike.create({
        data: { videoId, userId },
      });

      await tx.videoStats.upsert({
        where: { videoId },
        update: {
          likes: { increment: 1 },
        },
        create: {
          videoId,
          likes: 1,
        },
      });

      return { likedByMe: true };
    });
    if (result.likedByMe) {
      await recordUserActivation(userId, 'like_added');
    }

    // ✅ Always read likes from VideoLike
    const videoLikes = await prisma.videoLike.count({
      where: { videoId },
    });

    return NextResponse.json({
      likedByMe: result.likedByMe,
      videoLikes,
    });
  } catch (error) {
    console.error('Like toggle failed:', error);
    return NextResponse.json({ error: 'Failed to update like' }, { status: 500 });
  }
}
