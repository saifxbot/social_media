'use client';

import { useQuery } from '@tanstack/react-query';
import { AlertTriangle, UserX, RefreshCw, Clock, Timer, Users } from 'lucide-react';

import { MetricCard } from '../../components/analytics/engagement/MetricCard';
import { CohortRetentionGrid } from '../../components/analytics/retention/CohortRetentionGrid';
import { SessionFrequencyChart } from '../../components/analytics/retention/SessionFrequencyChart';
import { OnboardingFunnelChart } from '../../components/analytics/retention/OnboardingFunnelChart';
import { SessionMetricsTrendChart } from '../../components/analytics/retention/SessionMetricsTrendChart';

interface RetentionData {
  userLifecycleMix: {
    available: boolean;
    periodDays: 30;
    activeUsers: number;
    newUsers: number;
    returningUsers: number;
    resurrectedUsers: number;
    window: { start: string; end: string };
  };
  cohortRetention: Array<{
    cohortWeek: string;
    cohortSize: number;
    d1Rate: number | null;
    d7Rate: number | null;
    d30Rate: number | null;
  }>;

  churnSummary: {
    total: number;
    atRisk: number;
    churned: number;

    resurrectedLast30d: number | null;
    resurrectionRate: number | null;

    eligibleDormantUsers: number | null;
    resurrectionAvailable: boolean;
    resurrectionHistorySufficient: boolean;
    resurrectionPeriodHasData: boolean;

    resurrectionPeriodDays: number;
    resurrectionThresholdDays: number;

    resurrectionFirstEventAt: string | null;
    resurrectionLatestEventAt: string | null;
  };

  timeBetweenSessions: {
    medianHours: number | null;
    usersWithData: number;
    available: boolean;
  };

  sessionFrequencyDistribution: Array<{
    bucket: string;
    count: number;
  }>;

  onboardingFunnel: {
    started: number;
    completed: number;
    profile: number;
    firstVideo: number;
    firstPost: number;
    completionRate: number;
  };

  onboardingCompletion: {
    eligibleUsers: number;
    completedUsers: number;
    completionRate: number;
    windowDays: number;
  };

  acquisitionSourceQuality: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    cohortDays: 30;
    signupDays: 7;
    outcomeDays: 7;
    maturityDays: 15;
    partialCoverage: boolean;
    totalVisitors: number;
    totalSignups: number;
    totalActivated: number;
    totalD7Returned: number;
    sources: Array<{
      source: string;
      campaign: string;
      visitors: number;
      signups: number;
      signupRate: number | null;
      activated: number;
      activationRate: number | null;
      d7Returned: number;
      d7ReturnRate: number | null;
    }>;
    trackingStartedAt: string | null;
    window: { start: string | null; end: string | null };
  };

  visitorToSignupConversion: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    cohortDays: 30;
    conversionDays: 7;
    partialCoverage: boolean;
    visitors: number;
    convertedVisitors: number;
    emailConvertedVisitors: number;
    googleConvertedVisitors: number;
    googleSignupsWithoutBrowserLink: number;
    conversionRate: number | null;
    trackingStartedAt: string | null;
    window: { start: string | null; end: string | null };
  };

  timeToActivation: {
    available: boolean;
    periodDays: 30;
    eligibleUsers: number;
    activatedUsers: number;
    medianSeconds: number | null;
    trackingStartedAt: string | null;
    window: { start: string; end: string };
  };
  weeklyRetainedEngagedUsers: {
    available: boolean;
    status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
    firstWeekUsers: number;
    secondWeekUsers: number;
    retainedUsers: number;
    retentionRate: number | null;
    trackingStartedAt: string | null;
    firstWeek: { start: string; end: string };
    secondWeek: { start: string; end: string };
  };
  onboardingStepLatency: {
    periodDays: number;
    startedUsers: number;
    completedUsers: number;
    medianHours: number | null;
    p95Hours: number | null;
  } | null;

  inactivityTriggers: Array<{
    event: string;
    count: number;
  }>;

  sessionDurationTrend: Array<{
    date: string;
    avgDurationSec: number;
    sessionCount: number;
  }>;

  ttfmaTrend: Array<{
    date: string;
    avgTtfmaSec: number;
  }> | null;
}

export default function RetentionAnalyticsPage() {
  const { data, isLoading, isError } = useQuery<RetentionData>({
    queryKey: ['admin-retention-analytics'],

    queryFn: async () => {
      const res = await fetch('/api/analytics/admin/retention');

      if (!res.ok) {
        throw new Error('Failed to fetch retention analytics');
      }

      return res.json();
    },

    refetchInterval: 120_000,
  });

  if (isLoading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center">
          <div className="mx-auto mb-4 h-16 w-16 animate-spin rounded-full border-4 border-primary border-t-transparent" />

          <p className="text-gray-400">Loading retention data…</p>
        </div>
      </div>
    );
  }

  if (isError || !data) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#0a0a0a]">
        <div className="text-center text-red-500">
          <p className="mb-2 text-xl font-semibold">Failed to load retention analytics</p>

          <p className="text-sm text-gray-500">Please try again later</p>
        </div>
      </div>
    );
  }

  const { churnSummary, timeBetweenSessions, inactivityTriggers } = data;

  /*
   * Resurrection UI state
   *
   * Important distinction:
   *
   * unavailable:
   *   ClickHouse/config/query result is unavailable
   *
   * insufficient history:
   *   ClickHouse is available, but we do not have enough historical
   *   event data to prove 30+ days of inactivity
   *
   * valid 0:
   *   calculation is valid and no eligible dormant users returned
   */

  let resurrectionValue = '—';
  let resurrectionSubtitle = 'Analytics unavailable';
  let resurrectionTrend: 'up' | 'down' | 'neutral' = 'neutral';

  if (!churnSummary.resurrectionAvailable) {
    // ClickHouse itself is unreachable or not configured — the original
    // default message above is correct for this case.
  } else if (!churnSummary.resurrectionHistorySufficient) {
    resurrectionValue = '—';
    resurrectionSubtitle = 'Insufficient history';
  } else if (!churnSummary.resurrectionPeriodHasData) {
    // ClickHouse is reachable and has enough historical depth, but no event
    // has landed in the report window at all. This is NOT the same as
    // "unavailable" — it means the analytics pipeline has likely gone
    // stale/stopped ingesting, which is a distinct, actionable signal that
    // was previously masked by falling through to the generic message.
    resurrectionValue = '—';
    resurrectionSubtitle = churnSummary.resurrectionLatestEventAt
      ? `No recent activity data — latest event ${new Date(
          churnSummary.resurrectionLatestEventAt,
        ).toLocaleDateString()}. Analytics pipeline may be stale.`
      : 'No recent activity data — analytics pipeline may be stale.';
  } else if (churnSummary.resurrectedLast30d !== null && churnSummary.resurrectionRate !== null) {
    resurrectionValue = churnSummary.resurrectedLast30d.toLocaleString();

    resurrectionSubtitle =
      `${churnSummary.resurrectionRate}% of ` +
      `${(churnSummary.eligibleDormantUsers ?? 0).toLocaleString()} eligible dormant users returned`;

    resurrectionTrend = churnSummary.resurrectionRate > 5 ? 'up' : 'neutral';
  }

  /*
   * Time Between Sessions UI state
   *
   * The metric is precomputed by the retention aggregation job and
   * stored in UserEngagementMetrics.
   *
   * A null value means no valid aggregated session-gap data is
   * currently available.
   */

  let timeBetweenSessionsValue = '—';
  let timeBetweenSessionsSubtitle = 'No aggregated session data';

  if (timeBetweenSessions.available && timeBetweenSessions.medianHours !== null) {
    timeBetweenSessionsValue = `${timeBetweenSessions.medianHours.toLocaleString(undefined, {
      maximumFractionDigits: 2,
    })}h`;

    timeBetweenSessionsSubtitle =
      `Median across ${timeBetweenSessions.usersWithData.toLocaleString()} ` + `users with session-gap data`;
  }

  return (
    <div className="min-h-screen space-y-6 bg-[#0a0a0a] p-6">
      {/* Header */}
      <div className="mb-8">
        <h1 className="mb-2 text-3xl font-bold text-white">Retention & Churn</h1>

        <p className="text-gray-400">Cohort retention, churn predictors, and re-engagement signals</p>
      </div>

      {/* Mutually exclusive activity-based lifecycle groups. */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Active Users (30d)"
          value={data.userLifecycleMix.available ? data.userLifecycleMix.activeUsers.toLocaleString() : '—'}
          subtitle="Distinct signed-in users with a session"
          icon={<Users className="h-5 w-5" />}
          trend="neutral"
        />
        <MetricCard
          title="Newly Active (30d)"
          value={data.userLifecycleMix.available ? data.userLifecycleMix.newUsers.toLocaleString() : '—'}
          subtitle="First recorded session in this window"
          icon={<Users className="h-5 w-5" />}
          trend="neutral"
        />
        <MetricCard
          title="Returning (30d)"
          value={data.userLifecycleMix.available ? data.userLifecycleMix.returningUsers.toLocaleString() : '—'}
          subtitle="Also active in the preceding 30 days"
          icon={<RefreshCw className="h-5 w-5" />}
          trend="neutral"
        />
        <MetricCard
          title="Resurrected (30d)"
          value={data.userLifecycleMix.available ? data.userLifecycleMix.resurrectedUsers.toLocaleString() : '—'}
          subtitle="Earlier history, but inactive in the preceding 30 days"
          icon={<RefreshCw className="h-5 w-5" />}
          trend="neutral"
        />
      </div>

      {/* Churn summary cards */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="At-Risk Users"
          value={churnSummary.atRisk.toLocaleString()}
          subtitle={`of ${churnSummary.total.toLocaleString()} tracked`}
          icon={<AlertTriangle className="h-5 w-5" />}
          trend="down"
        />

        <MetricCard
          title="Churned Users"
          value={churnSummary.churned.toLocaleString()}
          subtitle="Inactive 30+ days"
          icon={<UserX className="h-5 w-5" />}
          trend="down"
        />

        <MetricCard
          title="Resurrected (30d)"
          value={resurrectionValue}
          subtitle={resurrectionSubtitle}
          icon={<RefreshCw className="h-5 w-5" />}
          trend={resurrectionTrend}
        />

        <MetricCard
          title="Onboarding Completion"
          value={`${data.onboardingCompletion.completionRate}%`}
          subtitle={`${data.onboardingCompletion.completedUsers.toLocaleString()} of ${data.onboardingCompletion.eligibleUsers.toLocaleString()} eligible users completed within ${
            data.onboardingCompletion.windowDays
          } days`}
          icon={<Clock className="h-5 w-5" />}
          trend={data.onboardingCompletion.completionRate >= 60 ? 'up' : 'down'}
        />
      </div>

      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2">
        <MetricCard
          title="Onboarding Step Latency (median)"
          value={data.onboardingStepLatency?.medianHours != null ? `${data.onboardingStepLatency.medianHours}h` : '—'}
          subtitle={
            data.onboardingStepLatency
              ? `Start → completion; ${data.onboardingStepLatency.completedUsers} matched of ${data.onboardingStepLatency.startedUsers} starts in 30d`
              : 'Measurement unavailable'
          }
          icon={<Clock className="h-5 w-5" />}
          trend="neutral"
        />
        <MetricCard
          title="Onboarding Step Latency (p95)"
          value={data.onboardingStepLatency?.p95Hours != null ? `${data.onboardingStepLatency.p95Hours}h` : '—'}
          subtitle="Only completed, same-user onboarding transitions"
          icon={<Clock className="h-5 w-5" />}
          trend="neutral"
        />
      </div>

      <MetricCard
        title="Visitor-to-Signup Conversion"
        value={
          data.visitorToSignupConversion.available && data.visitorToSignupConversion.conversionRate !== null
            ? `${(data.visitorToSignupConversion.conversionRate * 100).toFixed(1)}%`
            : '—'
        }
        subtitle={
          data.visitorToSignupConversion.status === 'not_armed'
            ? 'Tracking not activated after deployment'
            : data.visitorToSignupConversion.status === 'collecting'
            ? 'Waiting for the first complete 7-day signup window'
            : data.visitorToSignupConversion.status === 'unavailable'
            ? 'Visitor conversion data unavailable'
            : `${data.visitorToSignupConversion.convertedVisitors.toLocaleString()} of ${data.visitorToSignupConversion.visitors.toLocaleString()} landing-page visitors signed up within 7 days; ${data.visitorToSignupConversion.googleSignupsWithoutBrowserLink.toLocaleString()} matured Google signups lack a browser link${
                data.visitorToSignupConversion.partialCoverage ? ' (partial 30-day cohort)' : ''
              }`
        }
        icon={<Users className="h-5 w-5" />}
        trend="neutral"
      />

      <section className="space-y-4">
        <MetricCard
          title="Acquisition Source Quality"
          value={
            data.acquisitionSourceQuality.available ? data.acquisitionSourceQuality.totalSignups.toLocaleString() : '—'
          }
          subtitle={
            data.acquisitionSourceQuality.status === 'not_armed'
              ? 'Tracking not activated after deployment'
              : data.acquisitionSourceQuality.status === 'collecting'
              ? 'Waiting for the first complete signup and D7 return windows'
              : data.acquisitionSourceQuality.status === 'unavailable'
              ? 'Acquisition data unavailable'
              : `${data.acquisitionSourceQuality.totalSignups.toLocaleString()} signups, ${data.acquisitionSourceQuality.totalActivated.toLocaleString()} activated in 7 days, ${data.acquisitionSourceQuality.totalD7Returned.toLocaleString()} returned on day 7, from ${data.acquisitionSourceQuality.totalVisitors.toLocaleString()} first-touch visitors${
                  data.acquisitionSourceQuality.partialCoverage ? ' (partial 30-day cohort)' : ''
                }`
          }
          icon={<Users className="h-5 w-5" />}
          trend="neutral"
        />
        {data.acquisitionSourceQuality.available && data.acquisitionSourceQuality.sources.length > 0 && (
          <div className="overflow-x-auto rounded-lg border border-border">
            <table className="w-full text-left text-sm">
              <thead className="bg-muted/50">
                <tr>
                  <th className="px-3 py-2">Source / campaign</th>
                  <th className="px-3 py-2">Visitors</th>
                  <th className="px-3 py-2">Signup</th>
                  <th className="px-3 py-2">Activated</th>
                  <th className="px-3 py-2">D7 return</th>
                </tr>
              </thead>
              <tbody>
                {data.acquisitionSourceQuality.sources.slice(0, 10).map((row) => (
                  <tr key={`${row.source}:${row.campaign}`} className="border-t border-border">
                    <td className="px-3 py-2">
                      {row.source}
                      {row.campaign ? ` / ${row.campaign}` : ''}
                    </td>
                    <td className="px-3 py-2">{row.visitors.toLocaleString()}</td>
                    <td className="px-3 py-2">
                      {row.signups.toLocaleString()} (
                      {row.signupRate === null ? 'N/A' : `${(row.signupRate * 100).toFixed(1)}%`})
                    </td>
                    <td className="px-3 py-2">
                      {row.activated.toLocaleString()} (
                      {row.activationRate === null ? 'N/A' : `${(row.activationRate * 100).toFixed(1)}%`})
                    </td>
                    <td className="px-3 py-2">
                      {row.d7Returned.toLocaleString()} (
                      {row.d7ReturnRate === null ? 'N/A' : `${(row.d7ReturnRate * 100).toFixed(1)}%`})
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
            {data.acquisitionSourceQuality.sources.length > 10 && (
              <p className="px-3 py-2 text-xs text-muted-foreground">Showing top 10 sources by visitors.</p>
            )}
          </div>
        )}
      </section>

      {/* Cohort retention grid */}
      <CohortRetentionGrid data={data.cohortRetention} />

      <MetricCard
        title="Weekly Retained Engaged Users"
        value={
          data.weeklyRetainedEngagedUsers.available
            ? data.weeklyRetainedEngagedUsers.retainedUsers.toLocaleString()
            : '—'
        }
        subtitle={
          data.weeklyRetainedEngagedUsers.status === 'not_armed'
            ? 'Tracking not activated after deployment'
            : data.weeklyRetainedEngagedUsers.status === 'collecting'
            ? 'Collecting two complete UTC weeks of activity'
            : data.weeklyRetainedEngagedUsers.status === 'unavailable'
            ? 'Engagement data unavailable'
            : `${data.weeklyRetainedEngagedUsers.retainedUsers.toLocaleString()} of ${data.weeklyRetainedEngagedUsers.firstWeekUsers.toLocaleString()} prior-week engaged users returned (${
                data.weeklyRetainedEngagedUsers.retentionRate === null
                  ? 'N/A'
                  : `${(data.weeklyRetainedEngagedUsers.retentionRate * 100).toFixed(1)}%`
              })`
        }
        icon={<RefreshCw className="h-5 w-5" />}
        trend="neutral"
      />

      {/* Session summary */}
      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
        <MetricCard
          title="Time to Activation"
          value={
            !data.timeToActivation.available || data.timeToActivation.medianSeconds === null
              ? '—'
              : data.timeToActivation.medianSeconds < 60
              ? `${data.timeToActivation.medianSeconds.toFixed(1)}s`
              : data.timeToActivation.medianSeconds < 3600
              ? `${(data.timeToActivation.medianSeconds / 60).toFixed(1)}m`
              : `${(data.timeToActivation.medianSeconds / 3600).toFixed(1)}h`
          }
          subtitle={
            !data.timeToActivation.available
              ? 'Activation tracking unavailable'
              : data.timeToActivation.eligibleUsers === 0
              ? 'No eligible signups since tracking began'
              : `Median from signup · ${data.timeToActivation.activatedUsers.toLocaleString()} activated of ${data.timeToActivation.eligibleUsers.toLocaleString()} eligible users`
          }
          icon={<Clock className="h-5 w-5" />}
          trend="neutral"
        />
        <MetricCard
          title="Time Between Sessions"
          value={timeBetweenSessionsValue}
          subtitle={timeBetweenSessionsSubtitle}
          icon={<Timer className="h-5 w-5" />}
          trend="neutral"
        />
      </div>

      {/* Session duration + TTFMA trend */}
      <SessionMetricsTrendChart durationTrend={data.sessionDurationTrend} ttfmaTrend={data.ttfmaTrend} />

      {/* Session frequency + onboarding funnel */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <SessionFrequencyChart data={data.sessionFrequencyDistribution} />

        <OnboardingFunnelChart data={data.onboardingFunnel} />
      </div>

      {/* Inactivity triggers */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="border-b border-gray-800 p-6">
          <h3 className="text-lg font-semibold text-white">Inactivity Triggers</h3>

          <p className="mt-1 text-sm text-gray-500">
            Last user action before a 7-day inactivity gap — indicates where users disengage
          </p>
        </div>

        <div className="p-6">
          {inactivityTriggers.length === 0 ? (
            <p className="text-center text-sm text-gray-500">No inactivity trigger data yet</p>
          ) : (
            <div className="space-y-3">
              {inactivityTriggers.map(({ event, count }, i) => {
                const maxCount = inactivityTriggers[0].count;

                const pct = maxCount > 0 ? Math.round((count / maxCount) * 100) : 0;

                return (
                  <div key={event} className="flex items-center gap-3">
                    <span className="w-4 shrink-0 text-xs text-gray-600">{i + 1}</span>

                    <span className="w-36 shrink-0 text-sm text-gray-300">
                      {event.replace(/_/g, ' ').toLowerCase()}
                    </span>

                    <div className="flex-1 overflow-hidden rounded-full bg-gray-800">
                      <div
                        className="h-2 rounded-full bg-blue-500"
                        style={{
                          width: `${pct}%`,
                        }}
                      />
                    </div>

                    <span className="w-16 text-right text-sm tabular-nums text-gray-400">{count.toLocaleString()}</span>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
