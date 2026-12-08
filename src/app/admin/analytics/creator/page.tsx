'use client';

import { useQuery } from '@tanstack/react-query';
import { Star, Eye, Clock, TrendingUp, UserCheck, Repeat2, UserPlus } from 'lucide-react';
import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { CreatorLeaderboardTable } from '../../components/analytics/creator/CreatorLeaderboardTable';
import { CreatorWatchCharts } from '../../components/analytics/creator/CreatorWatchCharts';
import type { CreatorWatchDay } from '@/lib/analytics/creator-watch-trend';
import { buildCreatorCsv } from './export';

interface CreatorData {
  generatedAt?: string;
  watchTimeTrend?: CreatorWatchDay[];
  creators: Array<{
    channelId: number;
    name: string;
    handle: string;
    avatar: string | null;
    subscriberCount: number;
    videoCount: number;
    totalViews: number;
    watchHours30d: number;
    avgAttentionScore: number;
    avgCompletionRate: number;
    rpmCents: number;
  }>;
  platformAverages: {
    attentionScore: number;
    completionRate: number;
    engagementRate: number;
    totalScoredVideos: number;
  };
  creatorHealth: {
    periodDays: number;
    eligibleCreators: number;
    activeCreators: number;
    activeCreatorRate: number | null;
    previousActiveCreators: number;
    retainedCreators: number;
    creatorRetentionRate: number | null;
  };
  followerConversionRate: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    cohortDays: 30;
    followWindowDays: 7;
    partialCoverage: boolean;
    eligibleViewerCreatorPairs: number;
    convertedViewerCreatorPairs: number;
    followerConversionRate: number | null;
  };
  reachConcentration: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    creatorsWithQualifiedViews: number;
    attributedQualifiedViews: number;
    top1PercentShare: number | null;
    top5PercentShare: number | null;
    top10PercentShare: number | null;
  };
  uniqueReach: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    uniqueAccounts: number;
    reachedContents: number;
    reachedCreators: number;
    unattributedCreatorEvents: number;
  };
}

function pct1(value: number | null) {
  return value === null ? '—' : `${(value * 100).toFixed(1)}%`;
}

export default function CreatorAnalyticsPage() {
  const { data, isLoading, isError } = useQuery<CreatorData>({
    queryKey: ['admin-creator-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/analytics/admin/creator');
      if (!res.ok) throw new Error('Failed to fetch creator analytics');
      return res.json();
    },
    refetchInterval: 120_000,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-gray-400">Loading creator data…</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load creator analytics</p>
          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const { platformAverages, creatorHealth, reachConcentration, uniqueReach } = data;
  const hasUpdatedApi = Boolean(data.generatedAt && Array.isArray(data.watchTimeTrend));
  const totalWatchHours = data.creators.reduce((a, c) => a + c.watchHours30d, 0);
  const reachSubtitle = !reachConcentration.available
    ? reachConcentration.status === 'not_armed'
      ? 'Tracking not activated after deployment'
      : 'Qualified-view data unavailable'
    : reachConcentration.creatorsWithQualifiedViews === 0
    ? 'No attributed qualified views in the last 30 days'
    : `${reachConcentration.creatorsWithQualifiedViews.toLocaleString()} viewed creators · ${reachConcentration.attributedQualifiedViews.toLocaleString()} attributed qualified views${
        reachConcentration.partialCoverage ? ' · partial 30d history' : ' · 30d'
      }`;

  const exportCsv = () => {
    if (!data.generatedAt || !data.watchTimeTrend) return;
    const csv = buildCreatorCsv({ ...data, generatedAt: data.generatedAt, watchTimeTrend: data.watchTimeTrend });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `amanah-creators-30d-${data.generatedAt.slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-white">Creator Earnings & Reach</h1>
          <p className="text-gray-400">Attention quality, audience reach, and content performance by creator</p>
          {data.generatedAt && (
            <p className="mt-2 text-xs text-gray-500">
              Response generated {new Date(data.generatedAt).toLocaleString()}
            </p>
          )}
        </div>
        <button
          type="button"
          onClick={exportCsv}
          disabled={!hasUpdatedApi}
          title={hasUpdatedApi ? undefined : 'The connected API does not support this export yet'}
          className="rounded-lg border border-gray-700 px-3 py-2 text-sm text-white hover:border-gray-500 disabled:cursor-not-allowed disabled:opacity-50">
          Export aggregated CSV
        </button>
      </div>

      {!hasUpdatedApi && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          The connected dev API has not received the watch-time trend and CSV update yet. Existing creator metrics are
          still shown below.
        </div>
      )}

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          title="Unique Reach"
          value={uniqueReach.available ? uniqueReach.uniqueAccounts.toLocaleString() : '—'}
          subtitle={
            uniqueReach.available
              ? `Signed-in web accounts exposed · ${uniqueReach.partialCoverage ? 'partial 30d coverage' : '30d'}`
              : uniqueReach.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Exposure data unavailable'
          }
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Content with Reach"
          value={uniqueReach.available ? uniqueReach.reachedContents.toLocaleString() : '—'}
          subtitle="Distinct posts and videos exposed to signed-in web accounts"
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Creators with Reach"
          value={uniqueReach.available ? uniqueReach.reachedCreators.toLocaleString() : '—'}
          subtitle={
            uniqueReach.available
              ? `Creators attributed to exposure · ${uniqueReach.unattributedCreatorEvents.toLocaleString()} events missing creator ID`
              : 'Creator exposure data unavailable'
          }
          icon={<UserCheck className="h-5 w-5" />}
        />
        <MetricCard
          title="Active Creator Rate"
          value={pct1(creatorHealth.activeCreatorRate)}
          subtitle={`${creatorHealth.activeCreators.toLocaleString()} of ${creatorHealth.eligibleCreators.toLocaleString()} eligible creators · 30d`}
          icon={<UserCheck className="h-5 w-5" />}
        />
        <MetricCard
          title="Creator Retention Rate"
          value={pct1(creatorHealth.creatorRetentionRate)}
          subtitle={`${creatorHealth.retainedCreators.toLocaleString()} of ${creatorHealth.previousActiveCreators.toLocaleString()} previous-window creators`}
          icon={<Repeat2 className="h-5 w-5" />}
        />
        <MetricCard
          title="Avg Attention Score"
          value={platformAverages.totalScoredVideos ? platformAverages.attentionScore.toFixed(2) : 'N/A'}
          subtitle="Videos with views and known duration in the score window (0–1)"
          icon={<Star className="h-5 w-5" />}
          trend={
            platformAverages.totalScoredVideos ? (platformAverages.attentionScore >= 0.5 ? 'up' : 'down') : undefined
          }
        />
        <MetricCard
          title="Avg Completion Rate"
          value={`${Math.round(platformAverages.completionRate * 100)}%`}
          subtitle="Across videos included in the score window"
          icon={<TrendingUp className="h-5 w-5" />}
        />
        <MetricCard
          title="Scored Videos"
          value={platformAverages.totalScoredVideos.toLocaleString()}
          subtitle="With recent views and known duration"
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Total Watch Hours (30d)"
          value={totalWatchHours.toLocaleString() + 'h'}
          subtitle="Across top 30 creators"
          icon={<Clock className="h-5 w-5" />}
        />
      </div>

      <CreatorWatchCharts trend={data.watchTimeTrend ?? null} creators={data.creators} />
      <p className="text-xs text-gray-500">
        Daily watch hours include all eligible active channels; the comparison chart uses creators shown in the
        leaderboard. The watch-hours card sums only those displayed creators, so its total can differ from the daily
        trend.
      </p>

      <div>
        <h2 className="mb-3 text-xl font-semibold text-white">Follower Conversion</h2>
        <MetricCard
          title="Follower Conversion Rate"
          value={pct1(data.followerConversionRate.followerConversionRate)}
          subtitle={
            data.followerConversionRate.available
              ? `${data.followerConversionRate.convertedViewerCreatorPairs.toLocaleString()} new subscriptions / ${data.followerConversionRate.eligibleViewerCreatorPairs.toLocaleString()} qualified non-follower viewer–creator pairs · 7d follow window · ${
                  data.followerConversionRate.partialCoverage ? 'partial 30d cohort' : '30d cohort'
                }`
              : data.followerConversionRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : data.followerConversionRate.status === 'collecting'
              ? 'Collecting the first complete 7-day follow window'
              : 'Follower conversion data unavailable'
          }
          icon={<UserPlus className="h-5 w-5" />}
        />
        <p className="mt-2 text-xs text-gray-500">
          Qualified video views across all app surfaces; follower state is verified on the server.
        </p>
      </div>

      <div>
        <h2 className="mb-3 text-xl font-semibold text-white">Reach Concentration</h2>
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-3">
          <MetricCard
            title="Top 1% Reach Share"
            value={pct1(reachConcentration.top1PercentShare)}
            subtitle={reachSubtitle}
            icon={<Eye className="h-5 w-5" />}
          />
          <MetricCard
            title="Top 5% Reach Share"
            value={pct1(reachConcentration.top5PercentShare)}
            subtitle={reachSubtitle}
            icon={<Eye className="h-5 w-5" />}
          />
          <MetricCard
            title="Top 10% Reach Share"
            value={pct1(reachConcentration.top10PercentShare)}
            subtitle={reachSubtitle}
            icon={<Eye className="h-5 w-5" />}
          />
        </div>
        <p className="mt-2 text-xs text-gray-500">
          Tiers round up among creators with qualified views. Playbacks without a creator ID are excluded.
        </p>
      </div>

      <CreatorLeaderboardTable creators={data.creators} />

      <div className="rounded-xl border border-yellow-500/20 bg-yellow-500/5 p-4 text-sm text-yellow-400">
        <strong>RPM:</strong> Revenue per 1,000 views is not yet available — shown as "—". This will be populated once a
        revenue/payment event is connected to the analytics pipeline.
      </div>
    </div>
  );
}
