'use client';

import { Line, LineChart, ResponsiveContainer, Tooltip } from 'recharts';

type SparkPoint = { date: string; value: number | null };

export default function CohortSparkline({ points, label }: { points: SparkPoint[]; label: string }) {
  const observed = points.filter((point) => point.value !== null && Number.isFinite(point.value));
  if (observed.length < 2) return <p className="mt-3 text-xs text-gray-500">Trend collecting</p>;

  return (
    <div className="mt-3 h-12" role="img" aria-label={label}>
      <ResponsiveContainer width="100%" height="100%">
        <LineChart data={points} margin={{ top: 3, right: 2, bottom: 3, left: 2 }}>
          <Tooltip contentStyle={{ background: '#171717', border: '1px solid #374151', fontSize: 12 }} />
          <Line
            type="monotone"
            dataKey="value"
            name={label}
            stroke="#34d399"
            dot={false}
            strokeWidth={2}
            connectNulls={false}
            isAnimationActive={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
