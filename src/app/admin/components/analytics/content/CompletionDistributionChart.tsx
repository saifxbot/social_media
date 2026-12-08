'use client';

import { Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

interface Props {
  available: boolean;
  eligiblePlays: number;
  data: Array<{
    bucket: string;
    count: number;
    rate: number;
  }>;
}

export function CompletionDistributionChart({ available, eligiblePlays, data }: Props) {
  const formatted = data.map((item) => ({
    ...item,
    percentage: Math.round(item.rate * 1000) / 10,
  }));

  const emptyMessage = available ? 'No eligible video plays in the last 30 days' : 'Completion data is unavailable';

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Video Completion Distribution</h3>
        <p className="mt-1 text-sm text-gray-500">
          Highest completion milestone reached per video play context over the last 30 days
        </p>
      </div>
      <div className="p-6">
        {!available || eligiblePlays === 0 ? (
          <div className="flex h-[300px] items-center justify-center text-gray-500">
            <p>{emptyMessage}</p>
          </div>
        ) : (
          <>
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={formatted} margin={{ top: 4, right: 16 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="bucket" stroke="#6b7280" tick={{ fill: '#9ca3af', fontSize: 11 }} />
                <YAxis stroke="#6b7280" tick={{ fill: '#9ca3af' }} unit="%" domain={[0, 100]} allowDecimals={false} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#1a1a1a',
                    border: '1px solid #374151',
                    borderRadius: '8px',
                    color: '#fff',
                  }}
                  formatter={(value) => [`${Number(value ?? 0)}%`, 'Share of eligible plays']}
                  cursor={{ fill: 'rgba(255,255,255,0.03)' }}
                />
                <Bar dataKey="percentage" name="Share of eligible plays" fill="#3b82f6" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
            <p className="mt-3 text-right text-xs text-gray-500">
              Sample: {eligiblePlays.toLocaleString()} unique session-video play contexts
            </p>
          </>
        )}
      </div>
    </div>
  );
}
