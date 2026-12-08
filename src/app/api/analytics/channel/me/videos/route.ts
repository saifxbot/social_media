import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';

export async function GET(req: NextRequest) {
  const userId = await getUserId(req);

  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const videos = await prisma.video.findMany({
    where: { uploaderId: userId },
    include: {
      stats: true,
      watchHistories: true,
    },
  });

  return NextResponse.json(
    videos.map((v) => {
      const watchTimeSeconds = v.watchHistories.reduce((s, h) => s + h.progress, 0);

      return {
        videoId: v.id,
        title: v.title,
        thumbnail: v.thumbnail,
        views: v.stats?.views ?? 0,
        watchTimeSeconds,
        likes: v.stats?.likes ?? 0,
        comments: v.stats?.comments ?? 0,
        engagementRate: v.stats?.views ? ((v.stats.likes + v.stats.comments) / v.stats.views) * 100 : 0,
      };
    }),
  );
}
