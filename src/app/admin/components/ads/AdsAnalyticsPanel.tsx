'use client';

import { useEffect, useState } from 'react';

type AnalyticsPayload = {
  overview: {
    campaignsActive: number;
    campaignsPaused: number;
    campaignsPending: number;
    totalSpend: number;
    totalBudget: number;
    totalImpressions: number;
    totalClicks: number;
    totalConversions: number;
  };
  last14Days: {
    impressions: number;
    clicks: number;
    likes: number;
    conversions: number;
    ctr: number;
    cvr: number;
  };
  reviews: { pending: number; approved: number; rejected: number };
  topCampaigns: Array<{
    id: number;
    name: string;
    status: string;
    spent: number;
    budget: number;
    impressions: number;
    clicks: number;
    conversions: number;
    advertiser: { name: string | null; email: string | null };
  }>;
  fraudSignals: Array<{ ipHashPrefix: string; clicks24h: number }>;
};

function Kpi({ label, value }: { label: string; value: string }) {
  return (
    <div className="rounded-lg border border-gray-800 bg-[#111111] p-4">
      <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">{label}</p>
      <p className="mt-1 text-2xl font-bold text-white">{value}</p>
    </div>
  );
}

/** Cross-advertiser ads analytics panel (embedded in Ad Reviews → Analytics tab). */
export function AdsAnalyticsPanel({ enabled = true }: { enabled?: boolean }) {
  const [data, setData] = useState<AnalyticsPayload | null>(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    if (!enabled) return;
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError('');
      try {
        const res = await fetch('/api/admin/ads/analytics');
        const json = await res.json();
        if (cancelled) return;
        if (!res.ok) {
          setError(json.error?.message || 'Failed to load analytics');
          setData(null);
          return;
        }
        setData(json as AnalyticsPayload);
      } catch {
        if (!cancelled) setError('Failed to load analytics');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [enabled]);

  if (!enabled) return null;

  return (
    <div>
      <p className="mb-4 text-sm text-gray-500">
        Cross-advertiser spend, delivery health, conversions, and simple fraud signals.
      </p>

      {error && (
        <div className="mb-4 rounded-lg border border-red-800/50 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {loading && <p className="text-sm text-gray-400">Loading analytics…</p>}

      {data && (
        <div className="space-y-6">
          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="Active campaigns" value={String(data.overview.campaignsActive)} />
            <Kpi label="Total spend" value={`$${(data.overview.totalSpend ?? 0).toFixed(2)}`} />
            <Kpi label="Impressions (all-time)" value={data.overview.totalImpressions.toLocaleString()} />
            <Kpi label="Conversions (all-time)" value={data.overview.totalConversions.toLocaleString()} />
          </div>

          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
            <Kpi label="14d impressions" value={data.last14Days.impressions.toLocaleString()} />
            <Kpi label="14d clicks" value={data.last14Days.clicks.toLocaleString()} />
            <Kpi label="14d CTR" value={`${data.last14Days.ctr}%`} />
            <Kpi label="14d CVR (click→conv)" value={`${data.last14Days.cvr}%`} />
          </div>

          <div className="grid gap-3 sm:grid-cols-3">
            <Kpi label="Reviews pending" value={String(data.reviews.pending)} />
            <Kpi label="Reviews approved" value={String(data.reviews.approved)} />
            <Kpi label="Reviews rejected" value={String(data.reviews.rejected)} />
          </div>

          <section className="overflow-hidden rounded-lg border border-gray-800 bg-[#111111]">
            <div className="border-b border-gray-800 px-4 py-3">
              <h2 className="text-sm font-semibold text-white">Top campaigns by spend</h2>
            </div>
            <table className="w-full text-left text-sm">
              <thead className="bg-[#161616] text-xs uppercase text-gray-400">
                <tr>
                  <th className="px-4 py-2">Campaign</th>
                  <th className="px-4 py-2">Advertiser</th>
                  <th className="px-4 py-2">Spend</th>
                  <th className="px-4 py-2">Impr.</th>
                  <th className="px-4 py-2">Clicks</th>
                  <th className="px-4 py-2">Conv.</th>
                </tr>
              </thead>
              <tbody>
                {data.topCampaigns.map((c) => (
                  <tr key={c.id} className="border-t border-gray-800">
                    <td className="px-4 py-2 font-medium text-white">
                      {c.name}
                      <span className="ml-2 text-[10px] uppercase text-gray-500">{c.status}</span>
                    </td>
                    <td className="px-4 py-2 text-gray-400">
                      {c.advertiser.name || c.advertiser.email || '—'}
                    </td>
                    <td className="px-4 py-2 text-gray-300">${c.spent.toFixed(2)}</td>
                    <td className="px-4 py-2 text-gray-300">{c.impressions.toLocaleString()}</td>
                    <td className="px-4 py-2 text-gray-300">{c.clicks.toLocaleString()}</td>
                    <td className="px-4 py-2 text-gray-300">{c.conversions.toLocaleString()}</td>
                  </tr>
                ))}
                {data.topCampaigns.length === 0 && (
                  <tr>
                    <td colSpan={6} className="px-4 py-8 text-center text-gray-500">
                      No campaigns yet.
                    </td>
                  </tr>
                )}
              </tbody>
            </table>
          </section>

          <section className="rounded-lg border border-gray-800 bg-[#111111] p-4">
            <h2 className="text-sm font-semibold text-white">Fraud signals (24h)</h2>
            <p className="mt-1 text-xs text-gray-500">
              IPs with unusually high click volume (&gt;20 clicks / 24h).
            </p>
            {data.fraudSignals.length === 0 ? (
              <p className="mt-3 text-sm text-gray-500">No spikes detected.</p>
            ) : (
              <ul className="mt-3 space-y-1 text-sm text-gray-300">
                {data.fraudSignals.map((f) => (
                  <li key={f.ipHashPrefix}>
                    IP hash {f.ipHashPrefix}… — <strong>{f.clicks24h}</strong> clicks
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}
    </div>
  );
}
