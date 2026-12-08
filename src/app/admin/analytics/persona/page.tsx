'use client';

import { useQuery } from '@tanstack/react-query';
import { Eye, Zap, Shuffle, Compass, Target, Users } from 'lucide-react';
import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { ConsumptionStyleChart } from '../../components/analytics/persona/ConsumptionStyleChart';
import { CategoryAffinityChart } from '../../components/analytics/persona/CategoryAffinityChart';
import { SessionIntentChart } from '../../components/analytics/persona/SessionIntentChart';

interface PersonaData {
  coverage: { usersWithMetrics: number; totalUsers: number };
  consumptionStyleDistribution: Array<{ label: string; rawStyle: string; count: number; pct: number }>;
  sessionIntentDistribution: Array<{ intent: string; rawIntent: string; avg: number }>;
  topCategories: Array<{ category: string; avgAffinity: number; userCount: number }>;
  platformAverages: {
    watchCompletionRate: number;
    skipRate: number;
    contentDiversityScore: number;
    discoveryRate: number;
    interactionDensity: number;
    creatorLoyalty: number;
  };
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

export default function PersonaAnalyticsPage() {
  const { data, isLoading, isError } = useQuery<PersonaData>({
    queryKey: ['admin-persona-analytics'],
    queryFn: async () => {
      const res = await fetch('/api/analytics/admin/persona');
      if (!res.ok) throw new Error('Failed to fetch persona analytics');
      return res.json();
    },
    refetchInterval: 120_000,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />
          <p className="text-gray-400">Loading persona data…</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load persona analytics</p>
          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const { coverage, platformAverages } = data;
  const coveragePct =
    coverage.totalUsers > 0
      ? Math.round((coverage.usersWithMetrics / coverage.totalUsers) * 100)
      : 0;

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      {/* Header */}
      <div className="mb-8 flex items-start justify-between">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-white">Persona Distribution</h1>
          <p className="text-gray-400">How users consume content — behavior patterns across the platform</p>
        </div>
        <div className="rounded-lg border border-gray-700 bg-[#111111] px-4 py-2 text-right">
          <p className="text-2xl font-bold text-white">{coverage.usersWithMetrics.toLocaleString()}</p>
          <p className="text-xs text-gray-500">
            of {coverage.totalUsers.toLocaleString()} users ({coveragePct}% coverage)
          </p>
        </div>
      </div>

      {/* Platform average metric cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
        <MetricCard
          title="Avg Completion Rate"
          value={pct(platformAverages.watchCompletionRate)}
          subtitle="Watch depth"
          icon={<Eye className="h-5 w-5" />}
        />
        <MetricCard
          title="Avg Skip Rate"
          value={pct(platformAverages.skipRate)}
          subtitle="Skipped < 3s"
          icon={<Zap className="h-5 w-5" />}
          trend={platformAverages.skipRate > 0.3 ? 'down' : 'up'}
        />
        <MetricCard
          title="Avg Diversity Score"
          value={platformAverages.contentDiversityScore.toFixed(2)}
          subtitle="0 = mono, 1 = diverse"
          icon={<Shuffle className="h-5 w-5" />}
        />
        <MetricCard
          title="Avg Discovery Rate"
          value={pct(platformAverages.discoveryRate)}
          subtitle="Non-followed creators"
          icon={<Compass className="h-5 w-5" />}
        />
        <MetricCard
          title="Interaction Density"
          value={`${platformAverages.interactionDensity.toFixed(2)}/min`}
          subtitle="Actions per watch minute"
          icon={<Target className="h-5 w-5" />}
        />
        <MetricCard
          title="Creator Loyalty"
          value={pct(platformAverages.creatorLoyalty)}
          subtitle="Sessions with top creator"
          icon={<Users className="h-5 w-5" />}
        />
      </div>

      {/* Consumption style + session intent */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <ConsumptionStyleChart data={data.consumptionStyleDistribution} />
        <SessionIntentChart data={data.sessionIntentDistribution} />
      </div>

      {/* Category affinity full-width */}
      <CategoryAffinityChart data={data.topCategories} />
    </div>
  );
}
