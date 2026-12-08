import { NextRequest, NextResponse } from 'next/server';
import { requireAuth } from '@/lib/middleware';
import prisma from '@/lib/prisma/prisma';
import { queryClickHouse } from '@/lib/clickhouse';
import { getVideoBehaviorMetrics } from '@/lib/analytics/video-behavior';
import { getQualifiedViewsMetric } from '@/lib/analytics/qualified-views';
import { getVideoStartupTimeMetric } from '@/lib/analytics/video-startup-time';
import { getEngagementPerQualifiedView } from '@/lib/analytics/engagement-per-qualified-view';
import { getContentHalfLifeMetric } from '@/lib/analytics/content-half-life';
import { getRecommendationNoveltyDiversityMetric } from '@/lib/analytics/recommendation-novelty-diversity';
import { getWatchCompletionRateMetric } from '@/lib/analytics/watch-completion-rate';
import { getQualifiedWatchTimePerActiveUser } from '@/lib/analytics/qualified-watch-time-per-active-user';
import { getPlayRateMetric } from '@/lib/analytics/play-rate';
import { getFeedImpressionQualifiedViewRate } from '@/lib/analytics/feed-impression-qualified-view-rate';
import { getNegativeFeedbackRateMetric } from '@/lib/analytics/negative-feedback-rate';
import { deriveContentReportRate } from '@/lib/analytics/content-report-rate';
import { getRepeatExposureFatigueMetric } from '@/lib/analytics/repeat-exposure-fatigue';
import { getVideoRebufferRatioMetric } from '@/lib/analytics/video-rebuffer-ratio';

export const dynamic = 'force-dynamic';

/**
 * GET /api/analytics/admin/content
 * Returns content performance data for the Content Performance dashboard.
 * Admin only.
 */
export async function GET(_req: NextRequest) {
  try {
    const authResult = await requireAuth(_req, 'analytics.view');
    if (!authResult.success) {
      const status = authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401;
      return NextResponse.json({ error: authResult.error!.message }, { status });
    }

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    const publicReady = {
      video: { visibility: 'PUBLIC' as const, status: 'READY' as const },
    };

    const [
      topVideos,
      bottomVideos,
      allVideoScores,
      dailyTrend,
      userMetricsAgg,
      videoBehavior,
      qualifiedViews,
      videoStartupTime,
      engagementPerQualifiedView,
      contentHalfLife,
      recommendationNoveltyDiversity,
      watchCompletionRate,
      qualifiedWatchTimePerActiveUser,
      playRate,
      feedImpressionQualifiedViewRate,
      negativeFeedbackRate,
      repeatExposureFatigue,
      videoRebufferRatio,
    ] = await Promise.all([
      // Top 10 videos by completion rate
      prisma.videoScore.findMany({
        where: { avgCompletionRate: { gt: 0 }, ...publicReady },
        orderBy: { avgCompletionRate: 'desc' },
        take: 10,
        select: {
          avgCompletionRate: true,
          engagementRate: true,
          trendingScore: true,
          video: {
            select: {
              id: true,
              title: true,
              category: true,
              duration: true,
              stats: { select: { views: true } },
            },
          },
        },
      }),

      // Bottom 10 videos with meaningful data (scored and had recent views)
      prisma.videoScore.findMany({
        where: {
          avgCompletionRate: { gt: 0 },
          viewVelocity: { gt: 0 },
          ...publicReady,
        },
        orderBy: { avgCompletionRate: 'asc' },
        take: 10,
        select: {
          avgCompletionRate: true,
          engagementRate: true,
          trendingScore: true,
          video: {
            select: {
              id: true,
              title: true,
              category: true,
              duration: true,
              stats: { select: { views: true } },
            },
          },
        },
      }),

      // All scored public videos for category aggregation
      prisma.videoScore.findMany({
        where: { ...publicReady },
        select: {
          avgCompletionRate: true,
          engagementRate: true,
          trendingScore: true,
          video: { select: { category: true } },
        },
      }),

      // 30-day daily watch time trend
      prisma.videoDailyAnalytics.groupBy({
        by: ['date'],
        where: { date: { gte: thirtyDaysAgo } },
        _sum: { watchTime: true, views: true },
        orderBy: { date: 'asc' },
      }),

      // Platform avg skip rate + completion rate from UserContentMetrics
      prisma.userContentMetrics.aggregate({
        _avg: { skipRate30d: true, watchCompletionRate30d: true },
        _count: { id: true },
      }),

      // 30-day completion distribution + rewatch KPI from raw playback events
      getVideoBehaviorMetrics(),

      getQualifiedViewsMetric(),

      getVideoStartupTimeMetric(),
      getEngagementPerQualifiedView(),
      getContentHalfLifeMetric(),
      getRecommendationNoveltyDiversityMetric(),
      getWatchCompletionRateMetric(),
      getQualifiedWatchTimePerActiveUser(),
      getPlayRateMetric(),
      getFeedImpressionQualifiedViewRate(),
      getNegativeFeedbackRateMetric(),
      getRepeatExposureFatigueMetric(),
      getVideoRebufferRatioMetric(),
    ]);

    // ── Category performance aggregation ─────────────────────────────────────
    const categoryMap: Record<string, { completion: number[]; engagement: number[]; trending: number[] }> = {};
    for (const vs of allVideoScores) {
      const cat = vs.video.category as string;
      if (!categoryMap[cat]) categoryMap[cat] = { completion: [], engagement: [], trending: [] };
      if (vs.avgCompletionRate > 0) categoryMap[cat].completion.push(vs.avgCompletionRate);
      if (vs.engagementRate > 0) categoryMap[cat].engagement.push(vs.engagementRate);
      if (vs.trendingScore > 0) categoryMap[cat].trending.push(vs.trendingScore);
    }

    // Abandonment rate by category from ClickHouse — empty map when unavailable
    const abandonmentRows = await queryClickHouse<{
      category: string;
      abandoned: string;
      started: string;
    }>(`
      SELECT
        JSONExtractString(properties, 'content_category')   AS category,
        countIf(event_name = 'VideoAbandoned')              AS abandoned,
        countIf(event_name = 'VideoPlayStarted')            AS started
      FROM analytics.events
      WHERE event_name IN ('VideoPlayStarted', 'VideoAbandoned')
        AND event_date >= today() - 30
        AND JSONExtractString(properties, 'content_category') != ''
      GROUP BY category
    `);
    const abandonmentByCategory: Record<string, number> = {};
    for (const r of abandonmentRows) {
      const s = Number(r.started);
      abandonmentByCategory[r.category] = s > 0 ? Math.round((Number(r.abandoned) / s) * 1000) / 1000 : 0;
    }

    const avg = (arr: number[]) => (arr.length ? arr.reduce((a, b) => a + b, 0) / arr.length : 0);
    const round2 = (n: number) => Math.round(n * 100) / 100;
    const round3 = (n: number) => Math.round(n * 1000) / 1000;

    const categoryPerformance = Object.entries(categoryMap)
      .filter(([, data]) => data.completion.length >= 2)
      .map(([category, data]) => ({
        category,
        avgCompletionRate: round3(avg(data.completion)),
        avgEngagementRate: round3(avg(data.engagement)),
        avgTrendingScore: round2(avg(data.trending)),
        videoCount: data.completion.length,
        abandonmentRate: abandonmentByCategory[category] ?? null,
      }))
      .sort((a, b) => b.avgCompletionRate - a.avgCompletionRate);

    // ── Video formatter ───────────────────────────────────────────────────────
    type VideoScoreRow = (typeof topVideos)[0];
    const formatVideo = (vs: VideoScoreRow) => ({
      id: vs.video.id,
      title: vs.video.title,
      category: vs.video.category as string,
      duration: vs.video.duration ?? 0,
      views: vs.video.stats?.views ?? 0,
      avgCompletionRate: round3(vs.avgCompletionRate),
      engagementRate: round3(vs.engagementRate),
      trendingScore: round2(vs.trendingScore),
    });

    return NextResponse.json({
      topVideos: topVideos.map(formatVideo),
      bottomVideos: bottomVideos.map(formatVideo),
      categoryPerformance,
      watchTimeTrend: dailyTrend.map((d) => ({
        date: d.date.toISOString().slice(0, 10),
        watchTimeSec: d._sum.watchTime ?? 0,
        views: d._sum.views ?? 0,
      })),
      platformAverages: {
        skipRate: round3(userMetricsAgg._avg.skipRate30d ?? 0),
        watchCompletionRate: round3(userMetricsAgg._avg.watchCompletionRate30d ?? 0),
        totalScoredVideos: allVideoScores.length,
      },
      videoBehavior,
      qualifiedViews,
      videoStartupTime,
      engagementPerQualifiedView,
      contentHalfLife,
      recommendationNoveltyDiversity,
      watchCompletionRate,
      qualifiedWatchTimePerActiveUser,
      playRate,
      feedImpressionQualifiedViewRate,
      negativeFeedbackRate,
      contentReportRate: deriveContentReportRate(negativeFeedbackRate),
      repeatExposureFatigue,
      videoRebufferRatio,
    });
  } catch (error) {
    console.error('[content] Error:', error);
    return NextResponse.json({ error: 'Internal server error' }, { status: 500 });
  }
}
