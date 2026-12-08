import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import { getChannelImageUrl } from '@/components/channel/utils';

const PERIOD_DAYS = 28;
// For MVP Preiod and delta is not implemented. we can add range selection in future
// structure kept for future use

function calcDelta(current: number, previous: number) {
  if (previous === 0) return current > 0 ? 100 : 0;
  return ((current - previous) / previous) * 100;
}

export async function GET(req: NextRequest) {
  const userId = await getUserId(req);

  if (!userId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const now = new Date();
  const currentStart = new Date();
  currentStart.setDate(now.getDate() - PERIOD_DAYS);

  const previousStart = new Date();
  previousStart.setDate(now.getDate() - PERIOD_DAYS * 2);

  // first get user channel handle

  const channelDetails = await prisma.channel.findFirst({
    where: { ownerId: userId },
    select: {
      name: true,
      avatar: true,
      handle: true,
      _count: {
        select: {
          subscribers: true,
        },
      },
    },
  });

  // Get user's videos
  const videos = await prisma.video.findMany({
    where: { uploaderId: userId },
    select: { id: true },
  });

  const videoIds = videos.map((v) => v.id);

  const videoStats = await prisma.videoStats.aggregate({
    where: {
      videoId: { in: videoIds },
    },
    _sum: {
      views: true,
      likes: true,
      comments: true,
    },
  });

  const totalWatchTimeSeconds = await prisma.watchHistory.aggregate({
    where: {
      videoId: { in: videoIds },
    },
    _sum: {
      progress: true,
    },
  });

  const timeSeriesRaw = await prisma.videoDailyAnalytics.groupBy({
    by: ['date'],
    where: {
      videoId: { in: videoIds },
    },
    _sum: {
      views: true,
      likes: true,
      comments: true,
      watchTime: true,
    },
    orderBy: {
      date: 'asc',
    },
  });

  const timeSeries = timeSeriesRaw.map((item) => ({
    date: item.date,
    views: item._sum.views ?? 0,
    likes: item._sum.likes ?? 0,
    comments: item._sum.comments ?? 0,
    watchTime: item._sum.watchTime ?? 0,
  }));

  // ---- Current period ----
  const current = await prisma.videoDailyAnalytics.aggregate({
    where: {
      videoId: { in: videoIds },
      date: { gte: currentStart },
    },
    _sum: {
      views: true,
      watchTime: true,
      likes: true,
      comments: true,
    },
  });

  // ---- Previous period ----
  const previous = await prisma.videoDailyAnalytics.aggregate({
    where: {
      videoId: { in: videoIds },
      date: { gte: previousStart, lt: currentStart },
    },
    _sum: {
      views: true,
      watchTime: true,
      likes: true,
      comments: true,
    },
  });

  const currentViews = current._sum.views ?? 0;
  const previousViews = previous._sum.views ?? 0;

  const currentWatchSeconds = current._sum.watchTime ?? 0;
  const previousWatchSeconds = previous._sum.watchTime ?? 0;

  const subscribers = await prisma.subscription.count({
    where: { channel: { ownerId: userId } },
  });

  return NextResponse.json({
    channelDetails: channelDetails
      ? {
          ...channelDetails,
          avatar: getChannelImageUrl(channelDetails.avatar),
        }
      : null,
    timeSeries,
    totalViews: {
      value: videoStats._sum.views,
      delta: calcDelta(currentViews, previousViews),
    },
    watchTimeSeconds: {
      value: totalWatchTimeSeconds._sum.progress ?? 0,
      delta: calcDelta(currentWatchSeconds, previousWatchSeconds),
    },
    subscribers: {
      value: subscribers,
      delta: 0,
    },
    totalVideos: {
      value: videoIds.length,
      delta: 0,
    },
    engagementRate: {
      value:
        videoStats._sum.views === 0
          ? 0
          : (((videoStats._sum.likes ?? 0) + (videoStats._sum.comments ?? 0)) / (videoStats._sum.views ?? 0)) * 100,
      delta: 0,
    },
  });
}
