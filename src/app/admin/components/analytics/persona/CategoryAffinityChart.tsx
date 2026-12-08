'use client';

import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface Props {
  data: Array<{ category: string; avgAffinity: number; userCount: number }>;
}

export function CategoryAffinityChart({ data }: Props) {
  const formatted = data.map((d) => ({
    ...d,
    label: d.category.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
    pct: Math.round(d.avgAffinity * 100),
  }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Top Content Categories</h3>
        <p className="mt-1 text-sm text-gray-500">Average watch-time share per category across all users</p>
      </div>
      <div className="p-6">
        {data.length === 0 ? (
          <div className="flex h-[280px] items-center justify-center text-gray-500">
            <p>No affinity data yet</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <BarChart data={formatted} margin={{ top: 4, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="label" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af' }} unit="%" domain={[0, 100]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(value: number) => [`${value}%`, 'Avg affinity']}
                cursor={{ fill: 'rgba(59,130,246,0.1)' }}
              />
              <Bar dataKey="pct" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Avg affinity %" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
