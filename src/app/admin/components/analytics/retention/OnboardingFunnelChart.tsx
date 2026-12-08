'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

interface FunnelData {
  started: number;
  completed: number;
  profile: number;
  firstVideo: number;
  firstPost: number;
  completionRate: number;
}

const STEPS = [
  { key: 'started',    label: 'Onboarding Started', color: '#3b82f6' },
  { key: 'profile',    label: 'Profile Completed', color: '#8b5cf6' },
  { key: 'completed',  label: 'Onboarding Completed', color: '#10b981' },
  { key: 'firstPost',  label: 'First Post Created', color: '#ec4899' },
  { key: 'firstVideo', label: 'First Video Created', color: '#f59e0b' },
] as const;

export function OnboardingFunnelChart({ data }: { data: FunnelData }) {
  const chartData = STEPS.map(({ key, label, color }) => ({
    label,
    count: data[key],
    color,
    pct: data.started > 0 ? Math.round((data[key] / data.started) * 100) : 0,
  }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <div className="flex items-start justify-between">
          <div>
            <h3 className="text-lg font-semibold text-white">Onboarding Funnel</h3>
            <p className="mt-1 text-sm text-gray-500">New user activation milestones</p>
          </div>
          <div className="rounded-lg border border-green-500/20 bg-green-500/10 px-3 py-1.5 text-right">
            <p className="text-xl font-bold text-green-400">{data.completionRate}%</p>
            <p className="text-xs text-gray-500">Completion rate</p>
          </div>
        </div>
      </div>
      <div className="p-6">
        {data.started === 0 ? (
          <div className="flex h-[260px] items-center justify-center text-gray-500 text-sm">
            No onboarding data yet
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={260}>
            <BarChart data={chartData} margin={{ top: 4, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="label" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 10 }} />
              <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af' }} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(v: number, _: string, entry) => [
                  `${v.toLocaleString()} users (${entry.payload.pct}%)`,
                  'Count',
                ]}
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
              />
              <Bar dataKey="count" radius={[4, 4, 0, 0]}>
                {chartData.map((entry) => (
                  <Cell key={entry.label} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
