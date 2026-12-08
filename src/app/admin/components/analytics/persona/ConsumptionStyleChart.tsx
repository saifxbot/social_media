'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Cell } from 'recharts';

const STYLE_COLORS: Record<string, string> = {
  'Deep Viewer': '#3b82f6',
  'Passive Consumer': '#6b7280',
  'Social Viewer': '#10b981',
  'Binge Watcher': '#f59e0b',
  'Skimmer': '#ef4444',
  'Discovery Seeker': '#8b5cf6',
  'Loyal Follower': '#eab308',
};

interface Props {
  data: Array<{ label: string; rawStyle: string; count: number; pct: number }>;
}

export function ConsumptionStyleChart({ data }: Props) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Consumption Style Distribution</h3>
        <p className="mt-1 text-sm text-gray-500">Multi-label — users can appear in multiple styles</p>
      </div>
      <div className="p-6">
        {data.length === 0 ? (
          <div className="flex h-[280px] items-center justify-center text-gray-500">
            <p>No persona data computed yet</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={data} layout="vertical" margin={{ left: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" horizontal={false} />
              <XAxis type="number" stroke="#6b7280" tick={{ fill: '#9ca3af' }} unit=" users" />
              <YAxis
                type="category"
                dataKey="label"
                stroke="#6b7280"
                tick={{ fill: '#9ca3af', fontSize: 12 }}
                width={110}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(value: number, _name: string, entry) => [
                  `${value} users (${entry.payload.pct}%)`,
                  'Count',
                ]}
                cursor={{ fill: 'rgba(255,255,255,0.05)' }}
              />
              <Bar dataKey="count" radius={[0, 4, 4, 0]} name="Users">
                {data.map((entry) => (
                  <Cell key={entry.rawStyle} fill={STYLE_COLORS[entry.label] ?? '#3b82f6'} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
