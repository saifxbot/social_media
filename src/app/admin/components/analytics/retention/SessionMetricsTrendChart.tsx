'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface Props {
  durationTrend: Array<{ date: string; avgDurationSec: number; sessionCount: number }>;
  ttfmaTrend: Array<{ date: string; avgTtfmaSec: number }> | null;
}

export function SessionMetricsTrendChart({ durationTrend, ttfmaTrend }: Props) {
  // Merge both series on date
  const dateMap: Record<string, { date: string; durationMin?: number; ttfmaSec?: number }> = {};
  for (const d of durationTrend) {
    dateMap[d.date] = { date: d.date, durationMin: Math.round((d.avgDurationSec / 60) * 10) / 10 };
  }
  for (const t of ttfmaTrend ?? []) {
    if (!dateMap[t.date]) dateMap[t.date] = { date: t.date };
    dateMap[t.date].ttfmaSec = t.avgTtfmaSec;
  }
  const chartData = Object.values(dateMap).sort((a, b) => a.date.localeCompare(b.date));
  const shortDate = (d: string) => {
    const dt = new Date(d);
    return `${dt.getMonth() + 1}/${dt.getDate()}`;
  };

  const empty = chartData.length === 0;

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Session Duration & TTFMA Trend</h3>
        <p className="mt-1 text-sm text-gray-500">
          Avg session length (left) and Time to First Meaningful Action (right) — last 30 days
          {ttfmaTrend === null && <span className="ml-2 text-yellow-500">· TTFMA data unavailable or collecting</span>}
        </p>
      </div>
      <div className="p-6">
        {empty ? (
          <div className="flex h-[280px] items-center justify-center text-sm text-gray-500">
            No session data for the last 30 days
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={280}>
            <LineChart data={chartData}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis
                dataKey="date"
                stroke="#6b7280"
                tick={{ fill: '#9ca3af', fontSize: 11 }}
                tickFormatter={shortDate}
              />
              <YAxis
                yAxisId="left"
                stroke="#6b7280"
                tick={{ fill: '#9ca3af' }}
                tickFormatter={(v: number) => v.toFixed(1)}
                unit="m"
              />
              <YAxis yAxisId="right" orientation="right" stroke="#6b7280" tick={{ fill: '#9ca3af' }} unit="s" />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1a1a1a',
                  border: '1px solid #374151',
                  borderRadius: '8px',
                  color: '#fff',
                }}
                formatter={(v: number, name: string) =>
                  name === 'Avg Session' ? [`${v.toFixed(1)}m`, name] : [`${v}s`, name]
                }
                labelFormatter={shortDate}
              />
              <Legend wrapperStyle={{ color: '#9ca3af' }} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="durationMin"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
                name="Avg Session"
              />
              {ttfmaTrend !== null && (
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="ttfmaSec"
                  stroke="#10b981"
                  strokeWidth={2}
                  dot={false}
                  name="Avg TTFMA"
                />
              )}
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
