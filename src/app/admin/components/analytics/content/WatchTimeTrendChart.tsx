'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, Legend, ResponsiveContainer } from 'recharts';

interface Props {
  data: Array<{ date: string; watchTimeSec: number; views: number }>;
}

function fmtHours(sec: number) {
  return `${(sec / 3600).toFixed(1)}h`;
}

export function WatchTimeTrendChart({ data }: Props) {
  const formatted = data.map((d) => ({
    ...d,
    watchHours: Math.round((d.watchTimeSec / 3600) * 10) / 10,
    label: new Date(d.date).toLocaleDateString(undefined, { month: 'short', day: 'numeric' }),
  }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Watch Time Trend</h3>
        <p className="mt-1 text-sm text-gray-500">Total platform watch hours and views over the last 30 days</p>
      </div>
      <div className="p-6">
        {formatted.length === 0 ? (
          <div className="flex h-[300px] items-center justify-center text-gray-500">
            <p>No watch time data for the last 30 days</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <LineChart data={formatted}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="label" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
              <YAxis
                yAxisId="left"
                stroke="#6b7280"
                tick={{ fill: '#9ca3af' }}
                tickFormatter={fmtHours}
                unit="h"
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="#6b7280"
                tick={{ fill: '#9ca3af' }}
                tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`}
              />
              <Tooltip
                contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', borderRadius: '8px', color: '#fff' }}
                formatter={(value: number, name: string) =>
                  name === 'Watch Hours' ? [`${value}h`, name] : [value.toLocaleString(), name]
                }
              />
              <Legend wrapperStyle={{ color: '#9ca3af' }} />
              <Line
                yAxisId="left"
                type="monotone"
                dataKey="watchHours"
                stroke="#3b82f6"
                strokeWidth={2}
                dot={false}
                name="Watch Hours"
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="views"
                stroke="#10b981"
                strokeWidth={2}
                dot={false}
                name="Views"
              />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
