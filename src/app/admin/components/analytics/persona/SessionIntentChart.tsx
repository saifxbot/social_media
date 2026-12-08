'use client';

import { PieChart, Pie, Cell, Tooltip, Legend, ResponsiveContainer } from 'recharts';

const INTENT_COLORS: Record<string, string> = {
  'Quick': '#3b82f6',
  'Casual': '#10b981',
  'Deep Dive': '#8b5cf6',
  'Binge': '#f59e0b',
};

interface Props {
  data: Array<{ intent: string; rawIntent: string; avg: number }>;
}

export function SessionIntentChart({ data }: Props) {
  const chartData = data
    .filter((d) => d.avg > 0)
    .map((d) => ({ ...d, value: Math.round(d.avg * 100) }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Session Intent Distribution</h3>
        <p className="mt-1 text-sm text-gray-500">How users typically spend their sessions (30-day avg)</p>
      </div>
      <div className="p-6">
        {chartData.length === 0 ? (
          <div className="flex h-[280px] items-center justify-center text-gray-500">
            <p>No session data yet</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <PieChart>
              <Pie
                data={chartData}
                cx="50%"
                cy="50%"
                innerRadius={70}
                outerRadius={100}
                paddingAngle={3}
                dataKey="value"
                nameKey="intent"
                label={({ intent, value }) => `${value}%`}
                labelLine={false}
              >
                {chartData.map((entry) => (
                  <Cell key={entry.rawIntent} fill={INTENT_COLORS[entry.intent] ?? '#6b7280'} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(value: number, name: string) => [`${value}%`, name]}
              />
              <Legend
                wrapperStyle={{ color: '#9ca3af', fontSize: 13 }}
                formatter={(value) => <span style={{ color: '#9ca3af' }}>{value}</span>}
              />
            </PieChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
