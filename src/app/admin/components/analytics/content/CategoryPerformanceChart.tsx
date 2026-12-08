'use client';

import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
} from 'recharts';

interface Props {
  data: Array<{
    category: string;
    avgCompletionRate: number;
    avgEngagementRate: number;
    videoCount: number;
    abandonmentRate: number | null;
  }>;
}

export function CategoryPerformanceChart({ data }: Props) {
  const formatted = data.map((d) => ({
    ...d,
    name: d.category.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
    completion: Math.round(d.avgCompletionRate * 100),
    engagement: Math.round(d.avgEngagementRate * 1000) / 10,
    abandonment: d.abandonmentRate !== null ? Math.round(d.abandonmentRate * 100) : undefined,
  }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Category Performance</h3>
        <p className="mt-1 text-sm text-gray-500">Average completion and engagement rate by content category</p>
      </div>
      <div className="p-6">
        {formatted.length === 0 ? (
          <div className="flex h-[300px] items-center justify-center text-gray-500">
            <p>No category data yet</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={formatted} margin={{ top: 4, right: 16 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="name" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af' }} unit="%" domain={[0, 100]} />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(value: number, name: string) => [`${value}%`, name]}
                cursor={{ fill: 'rgba(255,255,255,0.03)' }}
              />
              <Legend wrapperStyle={{ color: '#9ca3af' }} />
              <Bar dataKey="completion" name="Completion Rate %" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              <Bar dataKey="engagement" name="Engagement Rate %" fill="#10b981" radius={[4, 4, 0, 0]} />
              <Bar dataKey="abandonment" name="Abandonment Rate %" fill="#ef4444" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
