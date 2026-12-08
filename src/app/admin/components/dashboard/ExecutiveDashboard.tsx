import { useState, useEffect } from 'react';
import {
  Users,
  FileText,
  AlertTriangle,
  Video,
  ShieldAlert,
  CheckCircle2,
  Clock,
  RefreshCw,
  HardDrive,
} from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

function formatRate(value: number | null | undefined) {
  return value == null ? 'N/A' : `${Math.round(value * 1000) / 10}%`;
}

function formatHours(value: number | null | undefined) {
  if (value == null) return 'N/A';
  if (value < 1) return `${Math.round(value * 60)}m`;
  return `${Math.round(value * 10) / 10}h`;
}

function formatLoadTime(value: number | null | undefined) {
  if (value == null) return 'N/A';
  return value < 1000 ? `${Math.round(value)} ms` : `${(value / 1000).toFixed(2)} s`;
}

interface ExecutiveDashboardProps {
  userRole: StaffRole;
  onNavigate: (view: string) => void;
}

export function ExecutiveDashboard({ userRole, onNavigate }: ExecutiveDashboardProps) {
  const [period, setPeriod] = useState<'today' | '7d' | '30d'>('7d');
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);

  const fetchDashboardData = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/dashboard?period=${period}`);
      const json = await res.json();
      if (res.ok) {
        setData(json);
      }
    } catch (err) {
      console.error('Failed to fetch dashboard metrics:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchDashboardData();
  }, [period]);

  return (
    <div className="space-y-6 p-6">
      {/* Header & Timeframe selector */}
      <div className="flex flex-col justify-between gap-4 border-b border-gray-800 pb-4 sm:flex-row sm:items-center">
        <div>
          <h2 className="text-xl font-bold text-white">Executive Operational Overview</h2>
          <p className="text-xs text-gray-400">
            Real-time platform metrics, trust & safety backlog, and media processing health
          </p>
        </div>
        <div className="flex items-center gap-3">
          <button
            onClick={fetchDashboardData}
            className="rounded-lg border border-gray-800 bg-[#161616] p-2 text-gray-300 transition hover:text-white"
            title="Refresh metrics">
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
          <div className="flex rounded-lg border border-gray-800 bg-[#141414] p-1">
            {(['today', '7d', '30d'] as const).map((p) => (
              <button
                key={p}
                onClick={() => setPeriod(p)}
                className={`rounded-md px-3 py-1 text-xs font-semibold transition ${
                  period === p ? 'bg-emerald-600 text-white shadow' : 'text-gray-400 hover:text-white'
                }`}>
                {p === 'today' ? 'Today' : p === '7d' ? 'Last 7 Days' : 'Last 30 Days'}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Primary Metrics Grid */}
      <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-4">
        {/* User Stats Card */}
        <div
          onClick={() => onNavigate('users')}
          className="group cursor-pointer rounded-xl border border-gray-800 bg-[#111111] p-5 transition hover:border-emerald-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Total / New Users</span>
            <Users className="h-5 w-5 text-emerald-400 transition group-hover:scale-110" />
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-white">{data?.users?.totalUsers ?? '...'}</p>
            <p className="mt-1 text-xs font-medium text-emerald-400">+{data?.users?.newUsers ?? 0} new in period</p>
          </div>
          <div className="mt-4 flex justify-between border-t border-gray-800/80 pt-3 text-[11px] text-gray-400">
            <span>
              Suspended: <strong className="text-amber-400">{data?.users?.suspendedUsers ?? 0}</strong>
            </span>
            <span>
              Banned: <strong className="text-red-400">{data?.users?.bannedUsers ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Content Volume Card */}
        <div
          onClick={() => onNavigate('content')}
          className="group cursor-pointer rounded-xl border border-gray-800 bg-[#111111] p-5 transition hover:border-emerald-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Content Volume</span>
            <FileText className="h-5 w-5 text-teal-400 transition group-hover:scale-110" />
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-white">
              {(data?.content?.totalPosts ?? 0) + (data?.content?.totalVideos ?? 0)}
            </p>
            <p className="mt-1 text-xs font-medium text-teal-400">
              +{data?.content?.recentContentVolume ?? 0} published in period
            </p>
          </div>
          <div className="mt-4 flex justify-between border-t border-gray-800/80 pt-3 text-[11px] text-gray-400">
            <span>
              Removed: <strong className="text-red-400">{data?.content?.removedContent ?? 0}</strong>
            </span>
            <span>
              Restored: <strong className="text-emerald-400">{data?.content?.restoredContent ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Report Backlog Card */}
        <div
          onClick={() => onNavigate('moderation')}
          className="group cursor-pointer rounded-xl border border-gray-800 bg-[#111111] p-5 transition hover:border-amber-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Report Cases Queue</span>
            <AlertTriangle className="h-5 w-5 text-amber-400 transition group-hover:scale-110" />
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-white">{data?.moderation?.openReports ?? '...'}</p>
            <p className="mt-1 flex items-center gap-1 text-xs font-medium text-amber-400">
              <Clock className="h-3 w-3" />
              {data?.moderation?.overdueReports ?? 0} SLA overdue
            </p>
          </div>
          <div className="mt-4 border-t border-gray-800/80 pt-3 text-[11px] text-gray-400">
            <span>
              Moderation Actions:{' '}
              <strong className="text-white">{data?.moderation?.moderationActionsTaken ?? 0}</strong>
            </span>
          </div>
        </div>

        {/* Media Pipeline Health */}
        <div
          onClick={() => onNavigate('media')}
          className="group cursor-pointer rounded-xl border border-gray-800 bg-[#111111] p-5 transition hover:border-emerald-500/50">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-gray-400">Media Pipeline</span>
            <Video className="h-5 w-5 text-sky-400 transition group-hover:scale-110" />
          </div>
          <div className="mt-3">
            <p className="text-2xl font-extrabold text-white">{data?.mediaOperations?.processingBacklog ?? 0}</p>
            <p className="mt-1 text-xs font-medium text-sky-400">Jobs in processing queue</p>
          </div>
          <div className="mt-4 flex justify-between border-t border-gray-800/80 pt-3 text-[11px] text-gray-400">
            <span>
              Failed Jobs: <strong className="text-red-400">{data?.mediaOperations?.failedJobs ?? 0}</strong>
            </span>
            <span className="flex items-center gap-1">
              <HardDrive className="h-3 w-3" />{' '}
              {Math.round((data?.mediaOperations?.storageConsumptionBytes ?? 0) / (1024 * 1024))} MB
            </span>
          </div>
        </div>
      </div>

      {/* Only the three aggregation-backed data sources are covered here; live cards have separate clocks. */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Nightly Dashboard Freshness</h3>
          <p className="mt-1 text-xs text-gray-500">
            Age of the oldest completed data watermark across video, user-content, and retention jobs. A partial run
            does not advance it.
          </p>
        </div>
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
          <p className="text-xs font-semibold text-gray-400">Oldest completed data</p>
          <p className="mt-3 text-2xl font-extrabold text-white">
            {data?.dashboardFreshness?.available ? formatHours(data.dashboardFreshness.ageHours) : 'N/A'}
          </p>
          <p className="mt-1 text-xs text-gray-500">
            {data?.dashboardFreshness?.status === 'stale'
              ? 'Stale: more than 36 hours behind'
              : data?.dashboardFreshness?.available
              ? 'All nightly sources are within 36 hours'
              : 'Waiting for successful nightly runs and migration'}
          </p>
          <div className="mt-4 grid gap-2 border-t border-gray-800 pt-3 text-xs text-gray-400 md:grid-cols-3">
            {(
              [
                ['video_analytics', 'Video analytics'],
                ['user_metrics', 'User-content metrics'],
                ['retention_metrics', 'Retention metrics'],
              ] as const
            ).map(([key, label]) => {
              const job = data?.dashboardFreshness?.jobs?.[key];
              return (
                <div key={key}>
                  <span>{label}: </span>
                  <strong className={job?.status === 'stale' ? 'text-amber-400' : 'text-gray-200'}>
                    {formatHours(job?.ageHours)}
                  </strong>
                  <span className="ml-1">({job?.status ?? 'unavailable'})</span>
                </div>
              );
            })}
          </div>
        </div>
      </div>

      {/* Event pipeline metrics use a fixed rolling seven-day window, independent of the selector above. */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Event Pipeline Quality</h3>
          <p className="mt-1 text-xs text-gray-500">
            Rolling seven-day quality signals. ClickHouse cards use persisted events; API acceptance uses received
            POSTs.
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3 2xl:grid-cols-5">
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Event Acceptance Rate</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.eventAcceptanceRate?.available ? formatRate(data.eventAcceptanceRate.acceptanceRate) : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.eventAcceptanceRate?.available
                ? `${data.eventAcceptanceRate.acceptedRequests} accepted / ${data.eventAcceptanceRate.totalRequests} POSTs; ${data.eventAcceptanceRate.rateLimitedRequests} rate-limited`
                : data?.eventAcceptanceRate?.unsettledRequests > 0
                ? `${data.eventAcceptanceRate.unsettledRequests} unsettled requests; review event API logs`
                : 'API-edge measurement unavailable'}
            </p>
            {data?.eventAcceptanceRate?.partialCoverage && (
              <p className="mt-1 text-xs text-amber-400">Partial history since tracking began</p>
            )}
            <p className="mt-1 text-xs text-gray-500">Excludes the newest minute while requests settle.</p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Unknown Identity Rate</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.eventPipelineHealth?.available ? formatRate(data.eventPipelineHealth.unknownIdentityRate) : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.eventPipelineHealth?.available
                ? `${data.eventPipelineHealth.unknownIdentityEvents} unknown / ${data.eventPipelineHealth.totalEvents} events`
                : 'ClickHouse measurement unavailable'}
            </p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Ingestion Latency p50</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.eventPipelineHealth?.latencyP50Ms != null ? `${data.eventPipelineHealth.latencyP50Ms} ms` : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">Client event time to ClickHouse; post-migration browser events</p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Ingestion Latency p95</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.eventPipelineHealth?.latencyP95Ms != null ? `${data.eventPipelineHealth.latencyP95Ms} ms` : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.eventPipelineHealth?.latencySamples ?? 0} samples;{' '}
              {data?.eventPipelineHealth?.clockSkewEvents ?? 0} future-timestamp events excluded
            </p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Late-Arriving Event Rate</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.lateArrivingEvents?.available ? formatRate(data.lateArrivingEvents.lateArrivalRate) : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.lateArrivingEvents?.available
                ? `${data.lateArrivingEvents.lateEvents} late / ${data.lateArrivingEvents.totalEvents} ingested events; >24h delay`
                : 'ClickHouse measurement unavailable'}
            </p>
            {data?.lateArrivingEvents?.available && (
              <p className="mt-1 text-xs text-gray-500">
                {data.lateArrivingEvents.futureTimestampEvents} events timestamped over 1s after ingestion; included in
                denominator
              </p>
            )}
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Required-Field Completeness</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.requiredFieldCompleteness?.available
                ? formatRate(data.requiredFieldCompleteness.completenessRate)
                : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.requiredFieldCompleteness?.available
                ? `${data.requiredFieldCompleteness.completeEvents} complete / ${data.requiredFieldCompleteness.totalEvents} ingested events`
                : 'ClickHouse measurement unavailable'}
            </p>
            {data?.requiredFieldCompleteness?.available && (
              <p className="mt-1 text-xs text-gray-500">
                Missing: event {data.requiredFieldCompleteness.missingFields.eventName}, session{' '}
                {data.requiredFieldCompleteness.missingFields.sessionId}, device{' '}
                {data.requiredFieldCompleteness.missingFields.deviceType}, platform{' '}
                {data.requiredFieldCompleteness.missingFields.platform}
              </p>
            )}
            <p className="mt-1 text-xs text-gray-500">
              Timestamp is required for ClickHouse storage; rejected events excluded.
            </p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Duplicate Event Rate</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.duplicateEventRate?.available ? formatRate(data.duplicateEventRate.duplicateRate) : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.duplicateEventRate?.available
                ? `${data.duplicateEventRate.duplicateEvents} duplicate rows / ${data.duplicateEventRate.totalEvents} ingested events`
                : 'ClickHouse measurement unavailable'}
            </p>
          </div>
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <p className="text-xs font-semibold text-gray-400">Schema Drift Incidents</p>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {data?.schemaDrift?.status === 'ready' ? data.schemaDrift.incidentCount : 'N/A'}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.schemaDrift?.status === 'ready'
                ? `Distinct deviations in 7 days; ${data.schemaDrift.kafkaMessagesChecked} raw Kafka messages checked`
                : data?.schemaDrift?.status === 'collecting'
                ? 'Waiting for raw Kafka event samples'
                : data?.schemaDrift?.status === 'stale'
                ? 'Schema check is more than 15 minutes old'
                : 'ClickHouse or Kafka schema check unavailable'}
            </p>
            {data?.schemaDrift?.findings?.length > 0 && (
              <p className="mt-2 text-xs text-amber-400">
                {data.schemaDrift.findings
                  .slice(0, 2)
                  .map((item: { detail: string }) => item.detail)
                  .join('; ')}
              </p>
            )}
          </div>
        </div>
      </div>

      {/* LCP measures initial browser navigation, not deprecated TTI or client-side route changes. */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Page Load Time (LCP)</h3>
          <p className="mt-1 text-xs text-gray-500">Initial browser page loads · rolling 30 days · p75/p95</p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
          {(['social', 'admin'] as const).map((surface) => {
            const metric = data?.pageLoadTime?.[surface];
            return (
              <div key={surface} className="rounded-xl border border-gray-800 bg-[#111111] p-5">
                <p className="text-xs font-semibold text-gray-400">
                  {surface === 'social' ? 'Social App' : 'Admin Dashboard'}
                </p>
                <div className="mt-3 flex gap-6">
                  <div>
                    <p className="text-[11px] text-gray-500">p75</p>
                    <p className="text-xl font-extrabold text-white">
                      {data?.pageLoadTime?.available ? formatLoadTime(metric?.p75Ms) : 'N/A'}
                    </p>
                  </div>
                  <div>
                    <p className="text-[11px] text-gray-500">p95</p>
                    <p className="text-xl font-extrabold text-white">
                      {data?.pageLoadTime?.available ? formatLoadTime(metric?.p95Ms) : 'N/A'}
                    </p>
                  </div>
                </div>
                <p className="mt-2 text-xs text-gray-500">
                  {data?.pageLoadTime?.available
                    ? `${metric?.sampleCount ?? 0} measured page loads`
                    : 'ClickHouse measurement unavailable'}
                </p>
              </div>
            );
          })}
        </div>
      </div>

      {/* Moderation Effectiveness */}
      <div className="space-y-3">
        <div>
          <h3 className="text-sm font-bold text-white">Moderation Effectiveness</h3>
          <p className="mt-1 text-xs text-gray-500">
            Enforcement, appeal outcomes, and response speed for the selected period
          </p>
        </div>
        <div className="grid grid-cols-1 gap-4 md:grid-cols-3">
          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400">Moderation Action Rate</span>
              <ShieldAlert className="h-5 w-5 text-amber-400" />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {formatRate(data?.moderation?.effectiveness?.moderationActionRate)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.moderation?.effectiveness?.enforcementActions ?? 0} actions /{' '}
              {data?.moderation?.effectiveness?.reportsReviewed ?? 0} reports reviewed
            </p>
          </div>

          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400">Appeal Overturn Rate</span>
              <RefreshCw className="h-5 w-5 text-emerald-400" />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {formatRate(data?.moderation?.effectiveness?.appealOverturnRate)}
            </p>
            <p className="mt-1 text-xs text-gray-500">
              {data?.moderation?.effectiveness?.appealsOverturned ?? 0} reversed /{' '}
              {data?.moderation?.effectiveness?.appealsDecided ?? 0} appeals decided
            </p>
          </div>

          <div className="rounded-xl border border-gray-800 bg-[#111111] p-5">
            <div className="flex items-center justify-between">
              <span className="text-xs font-semibold text-gray-400">Moderation Time to Action</span>
              <Clock className="h-5 w-5 text-sky-400" />
            </div>
            <p className="mt-3 text-2xl font-extrabold text-white">
              {formatHours(data?.moderation?.effectiveness?.medianTimeToActionHours)} median
            </p>
            <p className="mt-1 text-xs text-gray-500">
              p95 {formatHours(data?.moderation?.effectiveness?.p95TimeToActionHours)} across{' '}
              {data?.moderation?.effectiveness?.reportsWithMeasuredActionTime ?? 0} actioned reports
            </p>
          </div>
        </div>
      </div>

      {/* Reports Breakdown & Operations Details */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Reports by Category */}
        <div className="space-y-4 rounded-xl border border-gray-800 bg-[#111111] p-5">
          <div className="flex items-center justify-between">
            <h3 className="flex items-center gap-2 text-sm font-bold text-white">
              <ShieldAlert className="h-4 w-4 text-amber-400" />
              Report Categories Breakdown
            </h3>
            <button onClick={() => onNavigate('moderation')} className="text-xs text-emerald-400 hover:underline">
              View Queue &rarr;
            </button>
          </div>

          <div className="space-y-3">
            {data?.moderation?.reportsByCategory && Object.keys(data.moderation.reportsByCategory).length > 0 ? (
              Object.entries(data.moderation.reportsByCategory).map(([cat, count]: [string, any]) => (
                <div key={cat} className="space-y-1">
                  <div className="flex justify-between text-xs text-gray-300">
                    <span className="font-semibold">{cat}</span>
                    <span className="font-mono text-gray-400">{count} cases</span>
                  </div>
                  <div className="h-1.5 w-full overflow-hidden rounded-full bg-gray-800">
                    <div
                      className="h-full rounded-full bg-emerald-500"
                      style={{ width: `${Math.min(100, (count / (data.moderation.openReports || 1)) * 100)}%` }}></div>
                  </div>
                </div>
              ))
            ) : (
              <div className="py-6 text-center text-xs text-gray-500">No category reports in period</div>
            )}
          </div>
        </div>

        {/* Quick Launch Operations Gate */}
        <div className="space-y-4 rounded-xl border border-gray-800 bg-[#111111] p-5">
          <h3 className="flex items-center gap-2 text-sm font-bold text-white">
            <CheckCircle2 className="h-4 w-4 text-emerald-400" />
            Milestone 2 Minimum Launch Gate Status
          </h3>

          <div className="grid grid-cols-2 gap-3">
            {[
              { label: 'Admin Login & MFA', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Server-side RBAC', status: 'Enforced', color: 'text-emerald-400' },
              { label: 'User Search & Actions', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Content Removal / Restore', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Report Queue & Decisions', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Appeals Workflow', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Append-only Audit Logs', status: 'Operational', color: 'text-emerald-400' },
              { label: 'Media Pipeline Retry', status: 'Operational', color: 'text-emerald-400' },
            ].map((gate) => (
              <div key={gate.label} className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs">
                <p className="font-medium text-gray-400">{gate.label}</p>
                <p className={`mt-1 font-bold ${gate.color}`}>{gate.status}</p>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}
