import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware';
import prisma from '@/lib/prisma/prisma';
import { getCreatorHealthMetrics } from '@/lib/analytics/creator-health';
import { getReachConcentrationMetric } from '@/lib/analytics/reach-concentration';
import { getFollowerConversionRateMetric } from '@/lib/analytics/follower-conversion-rate';
import { getUniqueReachMetric } from '@/lib/analytics/unique-reach';
import { buildCreatorWatchTrend, creatorWatchWindow, type CreatorWatchRow } from '@/lib/analytics/creator-watch-trend';

export const dynamic = 'force-dynamic';

/**
 * GET /api/analytics/admin/creator
 * Creator Earnings & Reach dashboard data. Admin only.
 */
export async function GET(_req: NextRequest) {
  try {
    const authResult = await requireAuth(_req, 'analytics.view');
    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;
      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const now = new Date();
    const { start, end } = creatorWatchWindow(now);
    // Match the eight completed UTC date partitions used by the nightly score job.
    const scoreStart = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate() - 8));
    const scoreEnd = new Date(Date.UTC(now.getUTCFullYear(), now.getUTCMonth(), now.getUTCDate()));
    const scoredVideoWhere = {
      duration: { gt: 0 },
      videoDailyAnalytics: { some: { date: { gte: scoreStart, lt: scoreEnd }, views: { gt: 0 } } },
    } as const;

    const [
      channelStats,
      platformAgg,
      watchRows,
      creatorHealth,
      reachConcentration,
      followerConversionRate,
      uniqueReach,
    ] = await Promise.all([
      // Per-channel aggregated video scores
      prisma.channel.findMany({
        where: { moderationStatus: 'ACTIVE' },
        select: {
          id: true,
          name: true,
          handle: true,
          avatar: true,
          _count: { select: { subscribers: true, videos: true } },
          videos: {
            where: { status: 'READY', visibility: 'PUBLIC' },
            select: {
              duration: true,
              videoDailyAnalytics: {
                where: { date: { gte: scoreStart, lt: scoreEnd }, views: { gt: 0 } },
                select: { id: true },
                take: 1,
              },
              videoScore: {
                select: { attentionScore: true, avgCompletionRate: true, engagementRate: true, rpmCents: true },
              },
              stats: { select: { views: true } },
            },
          },
        },
        take: 100,
      }),

      // Platform-wide attention score average
      prisma.videoScore.aggregate({
        where: { video: { is: scoredVideoWhere } },
        _avg: { attentionScore: true, avgCompletionRate: true, engagementRate: true },
        _count: { id: true },
      }),

      // One daily/channel aggregation supports both the trend and existing leaderboard totals.
      prisma.$queryRaw<CreatorWatchRow[]>`
        SELECT v."channelId" AS channel_id, da.date::date::text AS date,
          SUM(da."watchTime")::bigint AS watch_seconds
        FROM "Video" v
        JOIN "VideoDailyAnalytics" da ON da."videoId" = v.id
        JOIN "Channel" ch ON ch.id = v."channelId"
        WHERE da.date >= ${start} AND da.date < ${end}
          AND v.status = 'READY' AND v.visibility = 'PUBLIC'
          AND ch."moderationStatus" = 'ACTIVE'
        GROUP BY v."channelId", da.date::date
      `,

      getCreatorHealthMetrics(),
      getReachConcentrationMetric(),
      getFollowerConversionRateMetric(),
      getUniqueReachMetric(),
    ]);

    const { secondsByChannel, watchTimeTrend } = buildCreatorWatchTrend(watchRows, now);

    const round3 = (n: number) => Math.round(n * 1000) / 1000;
    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);

    const creators = channelStats
      .map((ch) => {
        const scoredVideos = ch.videos.filter(
          (v) => v.videoScore && (v.duration ?? 0) > 0 && v.videoDailyAnalytics.length > 0,
        );
        const attentionScores = scoredVideos.map((v) => v.videoScore!.attentionScore);
        const completionRates = scoredVideos.map((v) => v.videoScore!.avgCompletionRate);
        const totalViews = ch.videos.reduce((a, v) => a + (v.stats?.views ?? 0), 0);
        const watchSec = secondsByChannel.get(ch.id) ?? 0;

        return {
          channelId: ch.id,
          name: ch.name,
          handle: ch.handle,
          avatar: ch.avatar,
          subscriberCount: ch._count.subscribers,
          videoCount: ch._count.videos,
          totalViews,
          watchHours30d: Math.round((watchSec / 3600) * 100) / 100,
          avgAttentionScore: round3(avg(attentionScores)),
          avgCompletionRate: round3(avg(completionRates)),
          // RPM stub — zero until revenue data is connected
          rpmCents: 0,
        };
      })
      .filter((c) => c.totalViews > 0)
      .sort((a, b) => b.avgAttentionScore - a.avgAttentionScore)
      .slice(0, 30);

    return NextResponse.json({
      generatedAt: now.toISOString(),
      creators,
      watchTimeTrend,
      creatorHealth,
      reachConcentration,
      followerConversionRate,
      uniqueReach,
      platformAverages: {
        attentionScore: round3(platformAgg._avg.attentionScore ?? 0),
        completionRate: round3(platformAgg._avg.avgCompletionRate ?? 0),
        engagementRate: round3(platformAgg._avg.engagementRate ?? 0),
        totalScoredVideos: platformAgg._count.id,
      },
    });
  } catch (error) {
    console.error('[creator] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
