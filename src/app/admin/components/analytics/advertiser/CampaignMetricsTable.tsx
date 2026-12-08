'use client';

interface CampaignRow {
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
}

function StatusBadge({ status }: { status: string }) {
  const colors: Record<string, string> = {
    ACTIVE: 'bg-green-500/20 text-green-400',
    PAUSED: 'bg-yellow-500/20 text-yellow-400',
    COMPLETED: 'bg-gray-500/20 text-gray-400',
    DRAFT: 'bg-blue-500/20 text-blue-400',
  };
  return (
    <span className={`rounded-full px-2 py-0.5 text-xs font-medium ${colors[status] ?? 'bg-gray-700 text-gray-400'}`}>
      {status}
    </span>
  );
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function MetricCell({ value, label, warn }: { value: number; label: string; warn?: boolean }) {
  return (
    <div className={`text-right tabular-nums text-sm ${warn ? 'text-red-400' : 'text-gray-300'}`}>
      {label}
    </div>
  );
}

export function CampaignMetricsTable({ campaigns }: { campaigns: CampaignRow[] }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Campaign Performance</h3>
        <p className="mt-1 text-sm text-gray-500">Latest daily snapshot per campaign</p>
      </div>
      {campaigns.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-gray-500">No campaigns yet</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-xs uppercase tracking-wider text-gray-500">
                <th className="px-4 py-3 text-left">Campaign</th>
                <th className="px-4 py-3 text-center">Status</th>
                <th className="px-4 py-3 text-right">Impr.</th>
                <th className="px-4 py-3 text-right">Viewability</th>
                <th className="px-4 py-3 text-right">Interaction</th>
                <th className="px-4 py-3 text-right">Skip Rate</th>
                <th className="px-4 py-3 text-right">Seg. Match</th>
                <th className="px-4 py-3 text-right">Fatigue</th>
                <th className="px-4 py-3 text-right">Load Impact</th>
                <th className="px-4 py-3 text-right">Conv.</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/50">
              {campaigns.map((c) => (
                <tr key={c.id} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3">
                    <p className="font-medium text-white">{c.name}</p>
                    <p className="text-xs text-gray-500">{c.startDate}{c.endDate ? ` → ${c.endDate}` : ''}</p>
                  </td>
                  <td className="px-4 py-3 text-center">
                    <StatusBadge status={c.status} />
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-300">
                    {c.totalImpressions.toLocaleString()}
                  </td>
                  {c.metrics ? (
                    <>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-300">{pct(c.metrics.viewabilityRate)}</td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-300">{pct(c.metrics.interactionRate)}</td>
                      <td className={`px-4 py-3 text-right tabular-nums ${c.metrics.skipRate > 0.7 ? 'text-red-400' : 'text-gray-300'}`}>
                        {pct(c.metrics.skipRate)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-300">{pct(c.metrics.audienceSegmentMatchRate)}</td>
                      <td className={`px-4 py-3 text-right tabular-nums ${c.metrics.frequencyFatigueScore > 0.5 ? 'text-red-400' : 'text-gray-300'}`}>
                        {c.metrics.frequencyFatigueScore.toFixed(2)}
                      </td>
                      <td className={`px-4 py-3 text-right tabular-nums ${c.metrics.adLoadImpact < -0.1 ? 'text-red-400' : 'text-gray-300'}`}>
                        {c.metrics.adLoadImpact >= 0 ? '+' : ''}{c.metrics.adLoadImpact.toFixed(2)}
                      </td>
                      <td className="px-4 py-3 text-right tabular-nums text-gray-300">{c.totalConversions.toLocaleString()}</td>
                    </>
                  ) : (
                    <td colSpan={7} className="px-4 py-3 text-center text-xs text-gray-600">
                      No metrics computed yet — run aggregate-ad-metrics.mjs
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
