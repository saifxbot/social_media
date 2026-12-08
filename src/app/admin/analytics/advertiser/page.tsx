'use client';

import { useQuery } from '@tanstack/react-query';
import { Eye, MousePointerClick, SkipForward, Users } from 'lucide-react';
import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { CampaignMetricsTable } from '../../components/analytics/advertiser/CampaignMetricsTable';

interface AdvertiserData {
  campaigns: Array<{
    id: number;
    name: string;
    status: string;
    startDate: string;
    endDate: string | null;
    totalImpressions: number;
    totalClicks: number;
    totalConversions: number;
    metrics: {
      viewabilityRate: number;
      interactionRate: number;
      skipRate: number;
      frequencyFatigueScore: number;
      audienceSegmentMatchRate: number;
      adLoadImpact: number;
      avgTimeToConversionHours: number;
    } | null;
  }>;
  platformAverages: {
    viewabilityRate: number;
    interactionRate: number;
    skipRate: number;
    frequencyFatigueScore: number;
    audienceSegmentMatchRate: number;
    adLoadImpact: number;
    totalImpressions: number;
    totalClicks: number;
    totalConversions: number;
    campaignsTracked: number;
  };
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

export default function AdvertiserAnalyticsPage() {
  const { data, isLoading, isError } = useQuery<AdvertiserData>({
    queryKey: ['admin-advertiser-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/analytics/admin/advertiser');
      if (!res.ok) throw new Error('Failed to fetch advertiser analytics');
      return res.json();
    },
    refetchInterval: 120_000,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-gray-400">Loading advertiser data…</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load advertiser analytics</p>
          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const { platformAverages } = data;

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      <div className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-white">Advertiser Performance</h1>
        <p className="text-gray-400">
          Viewability, skip rates, segment match, frequency fatigue, and conversion tracking
        </p>
      </div>

      {/* Platform-wide metric cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Avg Viewability Rate"
          value={pct(platformAverages.viewabilityRate)}
          subtitle="Watched ≥ 50% of ad duration"
          icon={<Eye className="h-5 w-5" />}
          trend={platformAverages.viewabilityRate >= 0.5 ? 'up' : 'down'}
        />
        <MetricCard
          title="Avg Interaction Rate"
          value={pct(platformAverages.interactionRate)}
          subtitle="Clicks per viewable impression"
          icon={<MousePointerClick className="h-5 w-5" />}
        />
        <MetricCard
          title="Avg Skip Rate"
          value={pct(platformAverages.skipRate)}
          subtitle="Skippable ads skipped"
          icon={<SkipForward className="h-5 w-5" />}
          trend={platformAverages.skipRate <= 0.5 ? 'up' : 'down'}
        />
        <MetricCard
          title="Avg Segment Match"
          value={pct(platformAverages.audienceSegmentMatchRate)}
          subtitle="Target audience reached"
          icon={<Users className="h-5 w-5" />}
          trend={platformAverages.audienceSegmentMatchRate >= 0.6 ? 'up' : 'neutral'}
        />
      </div>

      {/* Summary row */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5 text-center">
          <p className="text-2xl font-bold text-white">{platformAverages.totalImpressions.toLocaleString()}</p>
          <p className="mt-1 text-sm text-gray-500">Total impressions</p>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5 text-center">
          <p className="text-2xl font-bold text-white">{platformAverages.totalClicks.toLocaleString()}</p>
          <p className="mt-1 text-sm text-gray-500">Total clicks</p>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5 text-center">
          <p className="text-2xl font-bold text-white">{platformAverages.totalConversions.toLocaleString()}</p>
          <p className="mt-1 text-sm text-gray-500">Total conversions (proxy)</p>
        </div>
      </div>

      {/* Campaign table */}
      <CampaignMetricsTable campaigns={data.campaigns} />

      {/* Fatigue + load impact notes */}
      <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h4 className="mb-1 font-semibold text-white">Frequency Fatigue</h4>
          <p className="text-sm text-gray-400">
            Score 0–1. Measures engagement drop from exposure 1 → 5+. Values above{' '}
            <span className="text-red-400 font-medium">0.5</span> indicate significant fatigue — consider
            lowering frequency caps.
          </p>
          <p className="mt-2 text-sm font-medium">
            Platform avg:{' '}
            <span className={platformAverages.frequencyFatigueScore > 0.5 ? 'text-red-400' : 'text-green-400'}>
              {platformAverages.frequencyFatigueScore.toFixed(2)}
            </span>
          </p>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h4 className="mb-1 font-semibold text-white">Ad Load Impact</h4>
          <p className="text-sm text-gray-400">
            Delta in session engagement rate (sessions with ads minus sessions without). Negative values
            indicate ads are reducing session quality.
          </p>
          <p className="mt-2 text-sm font-medium">
            Platform avg:{' '}
            <span
              className={
                platformAverages.adLoadImpact < -0.1
                  ? 'text-red-400'
                  : platformAverages.adLoadImpact >= 0
                    ? 'text-green-400'
                    : 'text-yellow-400'
              }
            >
              {platformAverages.adLoadImpact >= 0 ? '+' : ''}
              {platformAverages.adLoadImpact.toFixed(3)}
            </span>
          </p>
        </div>
      </div>
    </div>
  );
}
