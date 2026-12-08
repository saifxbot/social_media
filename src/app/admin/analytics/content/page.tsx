'use client';

import { useQuery } from '@tanstack/react-query';
import {
  PlayCircle,
  SkipForward,
  BarChart2,
  Clock,
  Repeat2,
  Eye,
  ThumbsUp,
  ThumbsDown,
  Flag,
  MessageCircle,
  Share2,
  Bookmark,
} from 'lucide-react';
import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { CompletionRateTable } from '../../components/analytics/content/CompletionRateTable';
import { CategoryPerformanceChart } from '../../components/analytics/content/CategoryPerformanceChart';
import { WatchTimeTrendChart } from '../../components/analytics/content/WatchTimeTrendChart';
import { CompletionDistributionChart } from '../../components/analytics/content/CompletionDistributionChart';

type RepeatExposureBucket = {
  bucket: 'first' | 'second' | 'third' | 'four_plus';
  exposures: number;
  qualifiedViews: number;
  deepWatches: number;
  socialEngagements: number;
  likes: number;
  comments: number;
  shareInitiations: number;
  qualifiedViewRate: number | null;
  deepWatchRate: number | null;
  socialEngagementRate: number | null;
};

interface ContentData {
  topVideos: Array<{
    id: number;
    title: string;
    category: string;
    duration: number;
    views: number;
    avgCompletionRate: number;
    engagementRate: number;
    trendingScore: number;
  }>;
  bottomVideos: Array<{
    id: number;
    title: string;
    category: string;
    duration: number;
    views: number;
    avgCompletionRate: number;
    engagementRate: number;
    trendingScore: number;
  }>;
  categoryPerformance: Array<{
    category: string;
    avgCompletionRate: number;
    avgEngagementRate: number;
    avgTrendingScore: number;
    videoCount: number;
    abandonmentRate: number | null;
  }>;
  watchTimeTrend: Array<{ date: string; watchTimeSec: number; views: number }>;
  platformAverages: {
    skipRate: number;
    watchCompletionRate: number;
    totalScoredVideos: number;
  };
  watchCompletionRate: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    partialCoverage: boolean;
    started: number;
    completed: number;
    rate: number | null;
  };
  videoBehavior: {
    available: boolean;
    periodDays: number;
    eligiblePlays: number;
    rewatchedPlays: number;
    rewatchRate: number | null;
    completionDistribution: Array<{
      bucket: string;
      count: number;
      rate: number;
    }>;
  };
  qualifiedViews: {
    available: boolean;
    periodDays: 30;
    qualifiedViews: number;
  };
  contentHalfLife: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    windowDays: 30;
    eligibleVideos: number;
    videosWithQualifiedViews: number;
    medianHours: number | null;
    p95Hours: number | null;
    trackingStartedAt: string | null;
  };
  recommendationNoveltyDiversity: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    batches: number;
    totalVideoItems: number;
    novelVideoItems: number;
    noveltyRate: number | null;
    diversityScore: number | null;
    trackingStartedAt: string | null;
  };
  videoStartupTime: {
    available: boolean;
    periodDays: 30;
    sampleCount: number;
    p50Ms: number | null;
    p95Ms: number | null;
  };
  engagementPerQualifiedView: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    qualifiedViews: number;
    likes: number;
    comments: number;
    shares: number;
    saves: number;
    likesPer100Views: number | null;
    commentsPer100Views: number | null;
    sharesPer100Views: number | null;
    savesPer100Views: number | null;
  };
  negativeFeedbackRate: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    eligibleImpressions: number;
    negativeImpressions: number;
    hiddenImpressions: number;
    reportedImpressions: number;
    negativeFeedbackRate: number | null;
  };
  contentReportRate: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    eligibleImpressions: number;
    reportedImpressions: number;
    reportsPer1000Impressions: number | null;
  };
  qualifiedWatchTimePerActiveUser: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    qualifiedPlaybacks: number;
    activeUsers: number;
    totalQualifiedWatchSeconds: number;
    secondsPerActiveUser: number | null;
  };
  playRate: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    eligibleImpressions: number;
    playStarts: number;
    playRate: number | null;
  };
  feedImpressionQualifiedViewRate: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    eligibleImpressions: number;
    qualifiedImpressions: number;
    rate: number | null;
  };
  repeatExposureFatigue: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    outcomeMinutes: 10;
    qualifiedViewFatiguePp: number | null;
    deepWatchFatiguePp: number | null;
    socialEngagementFatiguePp: number | null;
    videoBuckets: RepeatExposureBucket[];
    postBuckets: RepeatExposureBucket[];
  };
  videoRebufferRatio: {
    available: boolean;
    periodDays: 30;
    sampleCount: number;
    playbackMs: number;
    rebufferMs: number;
    rebufferRatio: number | null;
  };
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function totalWatchHours(trend: ContentData['watchTimeTrend']) {
  const total = trend.reduce((a, d) => a + d.watchTimeSec, 0);
  return `${Math.round(total / 3600).toLocaleString()}h`;
}

export default function ContentAnalyticsPage() {
  const { data, isLoading, isError } = useQuery<ContentData>({
    queryKey: ['admin-content-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/analytics/admin/content');
      if (!res.ok) throw new Error('Failed to fetch content analytics');
      return res.json();
    },
    refetchInterval: 120000,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-gray-400">Loading content data…</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load content analytics</p>
          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const { platformAverages, watchTimeTrend, videoBehavior } = data;
  const engagement = data.engagementPerQualifiedView;
  const fatigue = data.repeatExposureFatigue;
  const fatigueState = fatigue.available
    ? fatigue.partialCoverage
      ? 'partial 30d coverage'
      : '30d'
    : fatigue.status === 'not_armed'
    ? 'Awaiting post-deploy tracking activation'
    : fatigue.status === 'collecting'
    ? 'Collecting completed 10-minute outcomes'
    : 'Exposure data unavailable';
  const fatigueValue = (value: number | null) =>
    value === null ? '—' : `${value > 0 ? '+' : ''}${value.toFixed(2)} pp`;
  const fatigueRates = (
    buckets: ContentData['repeatExposureFatigue']['videoBuckets'],
    key: 'qualifiedViewRate' | 'deepWatchRate' | 'socialEngagementRate',
  ) =>
    buckets
      .map(
        (item) =>
          `${item.bucket === 'four_plus' ? '4+' : item.bucket}: ${item[key] === null ? '—' : pct(item[key]!)} (${
            item.exposures
          })`,
      )
      .join(' · ');
  const recommendation = data.recommendationNoveltyDiversity;
  const recommendationSubtitle = recommendation.available
    ? `${recommendation.totalVideoItems.toLocaleString()} returned video items in ${recommendation.batches.toLocaleString()} signed-in home-feed batches · ${
        recommendation.partialCoverage ? 'partial 30d coverage' : '30d'
      }`
    : recommendation.status === 'not_armed'
    ? 'Activate after deployment'
    : 'Data unavailable';
  const engagementSubtitle = engagement.available
    ? `${engagement.qualifiedViews.toLocaleString()} qualified views · ${
        engagement.partialCoverage ? 'partial 30d coverage' : '30d'
      }`
    : engagement.status === 'not_armed'
    ? 'Awaiting post-deploy tracking activation'
    : 'Engagement data unavailable';

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-white">Content Performance</h1>
        <p className="text-gray-400">Watch completion, engagement, and watch time across all content</p>
      </div>

      {/* Metric cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title="Play Rate"
          value={data.playRate.playRate === null ? '—' : `${(data.playRate.playRate * 100).toFixed(2)}%`}
          subtitle={
            data.playRate.available
              ? `${data.playRate.playStarts.toLocaleString()} started / ${data.playRate.eligibleImpressions.toLocaleString()} eligible feed-video impressions · ${
                  data.playRate.partialCoverage ? 'partial 30d coverage' : '30d'
                }`
              : data.playRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Feed play data unavailable'
          }
          icon={<PlayCircle className="h-5 w-5" />}
        />
        <MetricCard
          title="Feed Impression to Qualified View Rate"
          value={
            data.feedImpressionQualifiedViewRate.rate === null
              ? '—'
              : `${(data.feedImpressionQualifiedViewRate.rate * 100).toFixed(2)}%`
          }
          subtitle={
            data.feedImpressionQualifiedViewRate.available
              ? `${data.feedImpressionQualifiedViewRate.qualifiedImpressions.toLocaleString()} qualified / ${data.feedImpressionQualifiedViewRate.eligibleImpressions.toLocaleString()} eligible feed-video impressions · ${
                  data.feedImpressionQualifiedViewRate.partialCoverage ? 'partial 30d coverage' : '30d'
                }`
              : data.feedImpressionQualifiedViewRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Feed qualified-view data unavailable'
          }
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Repeat Exposure: Qualified View"
          value={fatigueValue(fatigue.qualifiedViewFatiguePp)}
          subtitle={
            fatigue.available
              ? `1st − 4th+ rate · ${fatigueRates(fatigue.videoBuckets, 'qualifiedViewRate')} · ${fatigueState}`
              : fatigueState
          }
          icon={<Repeat2 className="h-5 w-5" />}
        />
        <MetricCard
          title="Repeat Exposure: 10s Watch"
          value={fatigueValue(fatigue.deepWatchFatiguePp)}
          subtitle={
            fatigue.available
              ? `1st − 4th+ rate · ${fatigueRates(fatigue.videoBuckets, 'deepWatchRate')} · ${fatigueState}`
              : fatigueState
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Repeat Exposure: Social Engagement"
          value={fatigueValue(fatigue.socialEngagementFatiguePp)}
          subtitle={
            fatigue.available
              ? `Post likes/comments/share initiations · ${fatigueRates(
                  fatigue.postBuckets,
                  'socialEngagementRate',
                )} · ${fatigueState}`
              : fatigueState
          }
          icon={<ThumbsUp className="h-5 w-5" />}
        />
        <MetricCard
          title="Qualified Views"
          value={data.qualifiedViews.available ? data.qualifiedViews.qualifiedViews.toLocaleString() : '—'}
          subtitle={
            data.qualifiedViews.available ? '≥3s active playback, ≥50% visible · 30d' : 'ClickHouse data unavailable'
          }
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Qualified Watch Time per Active User"
          value={
            data.qualifiedWatchTimePerActiveUser.secondsPerActiveUser === null
              ? '—'
              : `${data.qualifiedWatchTimePerActiveUser.secondsPerActiveUser.toFixed(2)} sec`
          }
          subtitle={
            data.qualifiedWatchTimePerActiveUser.available
              ? `${data.qualifiedWatchTimePerActiveUser.totalQualifiedWatchSeconds.toLocaleString()} qualified seconds / ${data.qualifiedWatchTimePerActiveUser.activeUsers.toLocaleString()} signed-in active web users · ${
                  data.qualifiedWatchTimePerActiveUser.partialCoverage ? 'partial 30d coverage' : '30d'
                } · web playback`
              : data.qualifiedWatchTimePerActiveUser.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Qualified watch-time data unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Negative Feedback Rate (Feed Posts)"
          value={
            data.negativeFeedbackRate.negativeFeedbackRate === null
              ? '—'
              : `${(data.negativeFeedbackRate.negativeFeedbackRate * 100).toFixed(2)}%`
          }
          subtitle={
            data.negativeFeedbackRate.available
              ? `${data.negativeFeedbackRate.negativeImpressions.toLocaleString()} negative exposures / ${data.negativeFeedbackRate.eligibleImpressions.toLocaleString()} eligible feed post exposures · ${data.negativeFeedbackRate.hiddenImpressions.toLocaleString()} hidden · ${data.negativeFeedbackRate.reportedImpressions.toLocaleString()} reported · ${
                  data.negativeFeedbackRate.partialCoverage ? 'partial 30d coverage' : '30d'
                }`
              : data.negativeFeedbackRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Negative feedback data unavailable'
          }
          icon={<ThumbsDown className="h-5 w-5" />}
        />
        <MetricCard
          title="Content Report Rate (Feed Posts)"
          value={
            data.contentReportRate.reportsPer1000Impressions === null
              ? '—'
              : data.contentReportRate.reportsPer1000Impressions.toFixed(2)
          }
          subtitle={
            data.contentReportRate.available
              ? `${data.contentReportRate.reportedImpressions.toLocaleString()} reported exposures / ${data.contentReportRate.eligibleImpressions.toLocaleString()} eligible feed post exposures · per 1,000 · ${
                  data.contentReportRate.partialCoverage ? 'partial 30d coverage' : '30d'
                }`
              : data.contentReportRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Content report data unavailable'
          }
          icon={<Flag className="h-5 w-5" />}
        />
        <MetricCard
          title="Recommendation Novelty"
          value={recommendation.noveltyRate === null ? '—' : pct(recommendation.noveltyRate)}
          subtitle={`${recommendation.novelVideoItems.toLocaleString()} items from categories unseen in prior 30d · ${recommendationSubtitle}`}
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Recommendation Category Diversity"
          value={recommendation.diversityScore === null ? '—' : recommendation.diversityScore.toFixed(2)}
          subtitle={`Normalized category Gini (1 = balanced) · ${recommendationSubtitle}`}
          icon={<BarChart2 className="h-5 w-5" />}
        />
        <MetricCard
          title="Content Half-Life (30d)"
          value={data.contentHalfLife.medianHours === null ? '—' : `${data.contentHalfLife.medianHours.toFixed(1)}h`}
          subtitle={
            data.contentHalfLife.status === 'not_armed'
              ? 'Activate after deployment'
              : data.contentHalfLife.status === 'collecting'
              ? 'Collecting a full 30-day cohort'
              : data.contentHalfLife.available
              ? `${data.contentHalfLife.videosWithQualifiedViews}/${
                  data.contentHalfLife.eligibleVideos
                } uploaded videos · p95 ${data.contentHalfLife.p95Hours?.toFixed(1) ?? '—'}h · createdAt proxy`
              : 'Data unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Likes per 100 Qualified Views"
          value={engagement.likesPer100Views === null ? '—' : engagement.likesPer100Views.toFixed(2)}
          subtitle={`${engagement.likes.toLocaleString()} likes · ${engagementSubtitle}`}
          icon={<ThumbsUp className="h-5 w-5" />}
        />
        <MetricCard
          title="Comments per 100 Qualified Views"
          value={engagement.commentsPer100Views === null ? '—' : engagement.commentsPer100Views.toFixed(2)}
          subtitle={`${engagement.comments.toLocaleString()} comments · ${engagementSubtitle}`}
          icon={<MessageCircle className="h-5 w-5" />}
        />
        <MetricCard
          title="Shares per 100 Qualified Views"
          value={engagement.sharesPer100Views === null ? '—' : engagement.sharesPer100Views.toFixed(2)}
          subtitle={`${engagement.shares.toLocaleString()} share initiations · ${engagementSubtitle}`}
          icon={<Share2 className="h-5 w-5" />}
        />
        <MetricCard
          title="Saves per 100 Qualified Views"
          value={engagement.savesPer100Views === null ? '—' : engagement.savesPer100Views.toFixed(2)}
          subtitle={`${engagement.saves.toLocaleString()} new Watch Later saves · ${engagementSubtitle}`}
          icon={<Bookmark className="h-5 w-5" />}
        />
        <MetricCard
          title="Video Startup Time p50"
          value={data.videoStartupTime.p50Ms === null ? '—' : `${Math.round(data.videoStartupTime.p50Ms)} ms`}
          subtitle={
            data.videoStartupTime.available
              ? `${data.videoStartupTime.sampleCount.toLocaleString()} first-frame samples · 30d`
              : 'ClickHouse data unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Video Startup Time p95"
          value={data.videoStartupTime.p95Ms === null ? '—' : `${Math.round(data.videoStartupTime.p95Ms)} ms`}
          subtitle={
            data.videoStartupTime.available
              ? 'Play event to first rendered frame · supported browsers'
              : 'ClickHouse data unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Rebuffer Ratio"
          value={
            data.videoRebufferRatio.rebufferRatio === null
              ? '—'
              : `${(data.videoRebufferRatio.rebufferRatio * 100).toFixed(2)}%`
          }
          subtitle={
            data.videoRebufferRatio.available
              ? `${data.videoRebufferRatio.sampleCount.toLocaleString()} measured web playbacks · 30d`
              : 'ClickHouse data unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Watch Completion Rate"
          value={data.watchCompletionRate.rate === null ? '—' : pct(data.watchCompletionRate.rate)}
          subtitle={
            data.watchCompletionRate.status === 'not_armed'
              ? 'Activate after deployment'
              : data.watchCompletionRate.available
              ? `${data.watchCompletionRate.completed.toLocaleString()} of ${data.watchCompletionRate.started.toLocaleString()} plays reached ≥98% or ended · ${
                  data.watchCompletionRate.partialCoverage ? 'partial 30d coverage' : '30d'
                }`
              : 'Completion data unavailable'
          }
          icon={<PlayCircle className="h-5 w-5" />}
        />
        <MetricCard
          title="Avg Skip Rate"
          value={pct(platformAverages.skipRate)}
          subtitle="Skipped within 3 seconds"
          icon={<SkipForward className="h-5 w-5" />}
          trend={platformAverages.skipRate <= 0.2 ? 'up' : 'down'}
        />
        <MetricCard
          title="Scored Videos"
          value={platformAverages.totalScoredVideos.toLocaleString()}
          subtitle="Videos with computed scores"
          icon={<BarChart2 className="h-5 w-5" />}
        />
        <MetricCard
          title="Total Watch Time (30d)"
          value={totalWatchHours(watchTimeTrend)}
          subtitle="Last 30 days"
          icon={<Clock className="h-5 w-5" />}
        />
        <MetricCard
          title="Rewatch Rate"
          value={videoBehavior.rewatchRate === null ? '—' : pct(videoBehavior.rewatchRate)}
          subtitle={
            videoBehavior.available
              ? `${videoBehavior.rewatchedPlays.toLocaleString()} of ${videoBehavior.eligiblePlays.toLocaleString()} eligible plays · 30d`
              : 'ClickHouse data unavailable'
          }
          icon={<Repeat2 className="h-5 w-5" />}
        />
      </div>

      {/* Watch time trend */}
      <WatchTimeTrendChart data={watchTimeTrend} />

      {/* Completion distribution */}
      <CompletionDistributionChart
        available={videoBehavior.available}
        eligiblePlays={videoBehavior.eligiblePlays}
        data={videoBehavior.completionDistribution}
      />

      {/* Category performance */}
      <CategoryPerformanceChart data={data.categoryPerformance} />

      {/* Top / bottom videos */}
      <CompletionRateTable topVideos={data.topVideos} bottomVideos={data.bottomVideos} />
    </div>
  );
}
