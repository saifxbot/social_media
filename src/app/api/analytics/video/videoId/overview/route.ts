import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';

export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest, props: { params: Promise<{ videoId: string }> }) {
  const videoId = Number(params.videoId);

  const video = await prisma.video.findUnique({
    where: { id: videoId },
    include: {
      stats: true,
      watchHistories: true,
      views: true,
    },
  });

  if (!video) {
    return NextResponse.json({ error: 'Video not found' }, { status: 404 });
  }

  const watchTime = video.watchHistories.reduce((s, h) => s + h.progress, 0);

  return NextResponse.json({
    views: video.stats?.views ?? 0,
    uniqueViewers: video.views.length,
    likes: video.stats?.likes ?? 0,
    comments: video.stats?.comments ?? 0,
    watchTimeSeconds: watchTime,
    avgWatchDuration: video.views.length > 0 ? watchTime / video.views.length : 0,
    completionRate: video.duration ? (watchTime / (video.duration * video.views.length)) * 100 : 0,
  });
}
