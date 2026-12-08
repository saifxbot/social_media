'use client';

import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Users, Clock, Eye, Activity, MessagesSquare, Search } from 'lucide-react';
import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { EngagementChart } from '../../components/analytics/engagement/EngagementChart';
import { FeatureUsageChart } from '../../components/analytics/engagement/FeatureUsageChart';
import { AtRiskUsersTable } from '../../components/analytics/engagement/AtRiskUsersTable';
import { ActiveUsersChart, type ActiveUserTrendPoint } from '../../components/analytics/engagement/ActiveUsersChart';
import { buildEngagementCsv } from './export';

interface EngagementData {
  generatedAt: string;
  trendDays: 7 | 30 | 90;
  overview: {
    dau: number;
    wau: number;
    mau: number;
    totalUsers: number;
    totalSessions: number;
    avgSessionDuration: number;
    dauMauRatio: string;
    wauMauRatio: string;
  };
  topFeatures: Array<{
    feature: string;
    count: number;
  }>;
  engagementTrend: Array<{
    date: string;
    sessions: number;
    pageViews: number;
  }>;
  activeUserTrend: ActiveUserTrendPoint[];
  conversationDepth: {
    periodDays: number;
    threadCount: number;
    totalReplies: number;
    averageRepliesPerThread: number | null;
    averageParticipantsPerThread: number | null;
  };
  zeroResultSearch: {
    available: boolean;
    periodDays: number;
    totalSearches: number;
    zeroResultSearches: number;
    zeroResultRate: number | null;
  };
  searchResultCtr: {
    available: boolean;
    periodDays: 30;
    resultImpressions: number;
    clickedResults: number;
    clickThroughRate: number | null;
  };
  searchSuccessRate: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'ready' | 'unavailable';
    periodDays: 30;
    partialCoverage: boolean;
    totalSearchSessions: number;
    successfulSearchSessions: number;
    searchSuccessRate: number | null;
  };
  engagedSessionRate: {
    available: boolean;
    periodDays: number;
    totalSessions: number;
    engagedSessions: number;
    engagedSessionRate: number | null;
  };
  notificationReengagement: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    partialCoverage: boolean;
    deliveredNotifications: number;
    openedNotifications: number;
    reengagedNotifications: number;
    openRate: number | null;
    reengagementRate: number | null;
  };
  crashFreeSessions: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    totalSessions: number;
    crashedSessions: number;
    crashFreeSessions: number;
    crashFreeRate: number | null;
  };
  followUnfollowRates: {
    available: boolean;
    status: 'not_armed' | 'unavailable' | 'ready';
    periodDays: 30;
    partialCoverage: boolean;
    activeUsers: number;
    followsAdded: number;
    followsRemoved: number;
    followsPer100ActiveUsers: number | null;
    unfollowsPer100ActiveUsers: number | null;
    netFollowsPer100ActiveUsers: number | null;
  };
  atRiskUsers: Array<{
    userId: string;
    username: string | null;
    email: string | null;
    name: string | null;
    riskScore: number;
    daysSinceLastActive: number;
    totalPageViews: number;
    avgSessionDuration: number;
  }>;
}

function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60);
  if (minutes < 60) return `${minutes}m`;
  const hours = Math.floor(minutes / 60);
  const remainingMinutes = minutes % 60;
  return `${hours}h ${remainingMinutes}m`;
}

function formatAverage(value: number | null): string {
  return value === null ? '—' : value.toFixed(2);
}

export default function EngagementAnalyticsPage() {
  const [trendDays, setTrendDays] = useState<7 | 30 | 90>(30);
  const { data, isLoading, isError } = useQuery<EngagementData>({
    queryKey: ['admin-engagement-analytics', trendDays],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/engagement?days=${trendDays}`);
      if (!res.ok) throw new Error('Failed to fetch analytics');
      return res.json();
    },
    refetchInterval: 60000, // Refetch every minute
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent"></div>
          <p className="text-muted-foreground">Loading analytics...</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load analytics</p>
          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const hasUpdatedApi = Boolean(data.generatedAt && data.trendDays && Array.isArray(data.activeUserTrend));

  const exportCsv = () => {
    if (!hasUpdatedApi) return;
    const summary = [
      {
        metric: 'Total registered users',
        value: data.overview.totalUsers,
        unit: 'users',
        window: 'all time',
        status: 'ready',
      },
      {
        metric: 'Total sessions',
        value: data.overview.totalSessions,
        unit: 'sessions',
        window: 'all time',
        status: 'ready',
      },
      {
        metric: 'Conversation depth',
        value: data.conversationDepth.averageRepliesPerThread,
        unit: 'replies per thread',
        window: '30 days',
        status: data.conversationDepth.averageRepliesPerThread === null ? 'empty' : 'ready',
      },
      {
        metric: 'Engaged session rate',
        value:
          data.engagedSessionRate.engagedSessionRate === null ? null : data.engagedSessionRate.engagedSessionRate * 100,
        unit: 'percent',
        window: `${data.engagedSessionRate.periodDays} days`,
        status: data.engagedSessionRate.available ? 'ready' : 'unavailable',
      },
      {
        metric: 'Crash-free sessions',
        value: data.crashFreeSessions.crashFreeRate === null ? null : data.crashFreeSessions.crashFreeRate * 100,
        unit: 'percent',
        window: '30 days',
        status: data.crashFreeSessions.status,
      },
      {
        metric: 'Zero-result search rate',
        value: data.zeroResultSearch.zeroResultRate === null ? null : data.zeroResultSearch.zeroResultRate * 100,
        unit: 'percent',
        window: `${data.zeroResultSearch.periodDays} days`,
        status: data.zeroResultSearch.available ? 'ready' : 'unavailable',
      },
      {
        metric: 'Search result CTR',
        value: data.searchResultCtr.clickThroughRate === null ? null : data.searchResultCtr.clickThroughRate * 100,
        unit: 'percent',
        window: '30 days',
        status: data.searchResultCtr.available ? 'ready' : 'unavailable',
      },
      {
        metric: 'Search success rate',
        value:
          data.searchSuccessRate.searchSuccessRate === null ? null : data.searchSuccessRate.searchSuccessRate * 100,
        unit: 'percent',
        window: '30 days',
        status: data.searchSuccessRate.status,
      },
      {
        metric: 'Follow rate',
        value: data.followUnfollowRates.followsPer100ActiveUsers,
        unit: 'per 100 active users',
        window: '30 days',
        status: data.followUnfollowRates.status,
      },
      {
        metric: 'Unfollow rate',
        value: data.followUnfollowRates.unfollowsPer100ActiveUsers,
        unit: 'per 100 active users',
        window: '30 days',
        status: data.followUnfollowRates.status,
      },
      {
        metric: 'Notification open rate',
        value: data.notificationReengagement.openRate === null ? null : data.notificationReengagement.openRate * 100,
        unit: 'percent',
        window: '30-day cohort',
        status: data.notificationReengagement.status,
      },
      {
        metric: 'Notification re-engagement rate',
        value:
          data.notificationReengagement.reengagementRate === null
            ? null
            : data.notificationReengagement.reengagementRate * 100,
        unit: 'percent',
        window: '30-day cohort',
        status: data.notificationReengagement.status,
      },
    ];
    const csv = buildEngagementCsv({ ...data, summary });
    const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
    const link = document.createElement('a');
    link.href = url;
    link.download = `amanah-engagement-${data.trendDays}d-${data.generatedAt.slice(0, 10)}.csv`;
    document.body.append(link);
    link.click();
    link.remove();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
  };

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      {/* Header */}
      <div className="mb-8 flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="mb-2 text-3xl font-bold text-white">Engagement Analytics</h1>
          <p className="text-gray-400">Track user behavior and engagement metrics</p>
          {hasUpdatedApi && (
            <p className="mt-2 text-xs text-gray-500">
              Updated {new Date(data.generatedAt).toLocaleString()} · active-user windows use UTC days
            </p>
          )}
        </div>
        <div className="flex flex-wrap items-center gap-2">
          <label htmlFor="engagement-trend-days" className="text-sm text-gray-400">
            Trend period
          </label>
          <select
            id="engagement-trend-days"
            value={trendDays}
            onChange={(event) => setTrendDays(Number(event.target.value) as 7 | 30 | 90)}
            className="rounded-lg border border-gray-700 bg-[#111111] px-3 py-2 text-sm text-white">
            <option value={7}>7 days</option>
            <option value={30}>30 days</option>
            <option value={90}>90 days</option>
          </select>
          <button
            type="button"
            onClick={exportCsv}
            disabled={!hasUpdatedApi}
            title={hasUpdatedApi ? undefined : 'The connected API does not support this dashboard update yet'}
            className="rounded-lg border border-gray-700 px-3 py-2 text-sm text-white hover:border-gray-500 disabled:cursor-not-allowed disabled:opacity-50">
            Export aggregated CSV
          </button>
        </div>
      </div>

      {!hasUpdatedApi && (
        <div role="status" className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-200">
          The connected dev API has not received this dashboard update yet. Existing metrics are shown; the new
          active-user trend and CSV export need the updated API.
        </div>
      )}

      {/* Overview Metrics */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        <MetricCard
          title="Daily Active Users"
          value={data.overview.dau.toLocaleString()}
          subtitle={`${data.overview.dauMauRatio}% of MAU`}
          icon={<Users className="h-6 w-6" />}
        />
        <MetricCard
          title="Weekly Active Users"
          value={data.overview.wau.toLocaleString()}
          subtitle={`${data.overview.wauMauRatio}% of MAU`}
          icon={<Activity className="h-6 w-6" />}
        />
        <MetricCard
          title="Monthly Active Users"
          value={data.overview.mau.toLocaleString()}
          subtitle={`${data.overview.totalSessions.toLocaleString()} total sessions`}
          icon={<Users className="h-6 w-6" />}
        />
        <MetricCard
          title="Avg Session Duration"
          value={formatDuration(data.overview.avgSessionDuration)}
          subtitle="Last 30 days"
          icon={<Clock className="h-6 w-6" />}
        />
        <MetricCard
          title="Conversation Depth"
          value={`${formatAverage(data.conversationDepth.averageRepliesPerThread)} replies`}
          subtitle={`${formatAverage(
            data.conversationDepth.averageParticipantsPerThread,
          )} participants · ${data.conversationDepth.threadCount.toLocaleString()} post threads · 30d`}
          icon={<MessagesSquare className="h-6 w-6" />}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
        <MetricCard
          title="Engaged Session Rate"
          value={
            data.engagedSessionRate.available && data.engagedSessionRate.engagedSessionRate !== null
              ? `${(data.engagedSessionRate.engagedSessionRate * 100).toFixed(1)}%`
              : '—'
          }
          subtitle={
            !data.engagedSessionRate.available
              ? 'Session analytics unavailable'
              : data.engagedSessionRate.totalSessions === 0
              ? 'No instrumented sessions in the last 30 days'
              : `${data.engagedSessionRate.engagedSessions.toLocaleString()} of ${data.engagedSessionRate.totalSessions.toLocaleString()} sessions · 30d`
          }
          icon={<Activity className="h-6 w-6" />}
        />
        <MetricCard
          title="Notification Open Rate"
          value={
            data.notificationReengagement.openRate === null
              ? '—'
              : `${(data.notificationReengagement.openRate * 100).toFixed(1)}%`
          }
          subtitle={
            data.notificationReengagement.available
              ? `${data.notificationReengagement.openedNotifications.toLocaleString()} opened / ${data.notificationReengagement.deliveredNotifications.toLocaleString()} created in-app notifications · 7-day open window${
                  data.notificationReengagement.partialCoverage ? ' · partial 30d coverage' : ''
                }`
              : data.notificationReengagement.status === 'collecting'
              ? 'Collecting the first complete 7-day notification cohort'
              : data.notificationReengagement.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Notification analytics unavailable'
          }
          icon={<Activity className="h-6 w-6" />}
        />
        <MetricCard
          title="Notification Re-Engagement"
          value={
            data.notificationReengagement.reengagementRate === null
              ? '—'
              : `${(data.notificationReengagement.reengagementRate * 100).toFixed(1)}%`
          }
          subtitle={
            data.notificationReengagement.available
              ? `${data.notificationReengagement.reengagedNotifications.toLocaleString()} of ${data.notificationReengagement.openedNotifications.toLocaleString()} opens led to a meaningful action in the same session within 30 min`
              : data.notificationReengagement.status === 'collecting'
              ? 'Collecting the first complete 7-day notification cohort'
              : data.notificationReengagement.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Notification analytics unavailable'
          }
          icon={<Activity className="h-6 w-6" />}
        />
        <MetricCard
          title="Crash-Free Sessions"
          value={
            data.crashFreeSessions.crashFreeRate === null
              ? '—'
              : `${(data.crashFreeSessions.crashFreeRate * 100).toFixed(2)}%`
          }
          subtitle={
            data.crashFreeSessions.available
              ? data.crashFreeSessions.totalSessions === 0
                ? 'No measured sessions yet'
                : `${data.crashFreeSessions.crashFreeSessions.toLocaleString()} of ${data.crashFreeSessions.totalSessions.toLocaleString()} sessions · uncaught client errors proxy · ${
                    data.crashFreeSessions.partialCoverage ? 'partial 30d coverage' : '30d'
                  }`
              : data.crashFreeSessions.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : 'Crash-free session data unavailable'
          }
          icon={<Activity className="h-6 w-6" />}
        />
        <MetricCard
          title="Zero-Result Search Rate"
          value={
            data.zeroResultSearch.available && data.zeroResultSearch.zeroResultRate !== null
              ? `${(data.zeroResultSearch.zeroResultRate * 100).toFixed(1)}%`
              : '—'
          }
          subtitle={
            !data.zeroResultSearch.available
              ? 'Search analytics unavailable'
              : data.zeroResultSearch.totalSearches === 0
              ? 'No tracked searches in the last 30 days'
              : `${data.zeroResultSearch.zeroResultSearches.toLocaleString()} of ${data.zeroResultSearch.totalSearches.toLocaleString()} searches · 30d`
          }
          icon={<Search className="h-6 w-6" />}
        />
        <MetricCard
          title="Search Result Click-Through Rate"
          value={
            data.searchResultCtr.available && data.searchResultCtr.clickThroughRate !== null
              ? `${(data.searchResultCtr.clickThroughRate * 100).toFixed(1)}%`
              : '—'
          }
          subtitle={
            !data.searchResultCtr.available
              ? 'Search result analytics unavailable'
              : data.searchResultCtr.resultImpressions === 0
              ? 'No tracked result impressions in the last 30 days'
              : `${data.searchResultCtr.clickedResults.toLocaleString()} of ${data.searchResultCtr.resultImpressions.toLocaleString()} rendered results clicked · 30d`
          }
          icon={<Search className="h-6 w-6" />}
        />
        <MetricCard
          title="Search Success Rate"
          value={
            data.searchSuccessRate.available && data.searchSuccessRate.searchSuccessRate !== null
              ? `${(data.searchSuccessRate.searchSuccessRate * 100).toFixed(1)}%`
              : '—'
          }
          subtitle={
            data.searchSuccessRate.available
              ? data.searchSuccessRate.totalSearchSessions === 0
                ? 'No tracked search sessions in this cohort'
                : `${data.searchSuccessRate.successfulSearchSessions.toLocaleString()} of ${data.searchSuccessRate.totalSearchSessions.toLocaleString()} search sessions · result click + 30s active consumption · ${
                    data.searchSuccessRate.partialCoverage ? 'partial 30d coverage' : '30d'
                  }`
              : data.searchSuccessRate.status === 'not_armed'
              ? 'Awaiting post-deploy tracking activation'
              : data.searchSuccessRate.status === 'collecting'
              ? 'Collecting completed 20-minute outcomes'
              : 'Search success data unavailable'
          }
          icon={<Search className="h-6 w-6" />}
        />
        <MetricCard
          title="Follow Rate"
          value={
            data.followUnfollowRates.available && data.followUnfollowRates.followsPer100ActiveUsers !== null
              ? data.followUnfollowRates.followsPer100ActiveUsers.toFixed(1)
              : '—'
          }
          subtitle={
            !data.followUnfollowRates.available
              ? data.followUnfollowRates.status === 'not_armed'
                ? 'Tracking not activated after deployment'
                : 'Follow analytics unavailable'
              : `${data.followUnfollowRates.followsAdded.toLocaleString()} channel/page follows · rate per 100 attributed active users · ${data.followUnfollowRates.activeUsers.toLocaleString()} active users${
                  data.followUnfollowRates.partialCoverage ? ' · partial 30d history' : ''
                }`
          }
          icon={<Users className="h-6 w-6" />}
        />
        <MetricCard
          title="Unfollow Rate"
          value={
            data.followUnfollowRates.available && data.followUnfollowRates.unfollowsPer100ActiveUsers !== null
              ? data.followUnfollowRates.unfollowsPer100ActiveUsers.toFixed(1)
              : '—'
          }
          subtitle={
            !data.followUnfollowRates.available
              ? data.followUnfollowRates.status === 'not_armed'
                ? 'Tracking not activated after deployment'
                : 'Follow analytics unavailable'
              : `${data.followUnfollowRates.followsRemoved.toLocaleString()} channel/page unfollows · rate per 100 attributed active users · ${data.followUnfollowRates.activeUsers.toLocaleString()} active users${
                  data.followUnfollowRates.partialCoverage ? ' · partial 30d history' : ''
                }`
          }
          icon={<Users className="h-6 w-6" />}
        />
      </div>

      <ActiveUsersChart data={data.activeUserTrend ?? []} />
      <section className="rounded-xl border border-gray-800 bg-[#111111] p-6 text-sm text-gray-300">
        <h2 className="mb-3 text-lg font-semibold text-white">How active users are counted</h2>
        <p>
          DAU is the number of distinct signed-in users with a session on one UTC day. WAU and MAU count distinct users
          in the rolling 7 and 30 UTC days ending on that date. DAU/MAU uses the same latest-day values. Source:
          PostgreSQL UserSession.
        </p>
        <p className="mt-2 text-gray-500">
          The trend selector changes this graph, session trend, average session duration and top-feature period. Other
          metric cards keep their own labelled measurement windows.
        </p>
      </section>

      {/* Engagement Trend Chart */}
      <EngagementChart data={data.engagementTrend} />

      {/* Feature Usage and At-Risk Users */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <FeatureUsageChart data={data.topFeatures} />
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-6 shadow-lg">
          <h3 className="mb-4 text-lg font-semibold text-white">Engagement Insights</h3>
          <div className="space-y-4">
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-4">
              <p className="mb-1 font-medium text-blue-400">DAU/MAU Ratio</p>
              <p className="text-2xl font-bold text-white">{data.overview.dauMauRatio}%</p>
              <p className="mt-1 text-sm text-gray-400">Stickiness score - higher is better</p>
            </div>
            <div className="rounded-lg border border-blue-500/20 bg-blue-500/10 p-4">
              <p className="mb-1 font-medium text-blue-400">WAU/MAU Ratio</p>
              <p className="text-2xl font-bold text-white">{data.overview.wauMauRatio}%</p>
              <p className="mt-1 text-sm text-gray-400">Weekly stickiness - higher is better</p>
            </div>
            <div className="rounded-lg border border-green-500/20 bg-green-500/10 p-4">
              <p className="mb-1 font-medium text-green-400">Active Users</p>
              <p className="text-2xl font-bold text-white">
                {data.overview.totalUsers > 0 ? ((data.overview.mau / data.overview.totalUsers) * 100).toFixed(1) : '0'}
                %
              </p>
              <p className="mt-1 text-sm text-gray-400">Percentage of users active this month</p>
            </div>
            <div className="rounded-lg border border-orange-500/20 bg-orange-500/10 p-4">
              <p className="mb-1 font-medium text-orange-400">At-risk users shown</p>
              <p className="text-2xl font-bold text-white">{data.atRiskUsers.length}</p>
              <p className="mt-1 text-sm text-gray-400">Up to 20 users in the table below</p>
            </div>
          </div>
        </div>
      </div>

      {/* At-Risk Users Table */}
      <AtRiskUsersTable users={data.atRiskUsers} />
    </div>
  );
}
