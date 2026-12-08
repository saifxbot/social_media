import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';

interface FeatureUsageChartProps {
  data: Array<{
    feature: string;
    count: number;
  }>;
}

export function FeatureUsageChart({ data }: FeatureUsageChartProps) {
  // Transform feature names to be more readable
  const formattedData = data.map((item) => ({
    ...item,
    name: item.feature.replace(/_/g, ' ').replace(/\b\w/g, (l) => l.toUpperCase()),
  }));

  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Top Features</h3>
        <p className="mt-1 text-sm text-gray-500">Most used features in the last 7 days</p>
      </div>
      <div className="p-6">
        {data.length === 0 ? (
          <div className="flex h-[300px] flex-col items-center justify-center text-gray-500">
            <svg className="mb-4 h-16 w-16 opacity-50" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M7 12l3-3 3 3 4-4M8 21l4-4 4 4M3 4h18M4 4h16v12a1 1 0 01-1 1H5a1 1 0 01-1-1V4z"
              />
            </svg>
            <p className="text-lg font-medium">No feature usage data yet</p>
            <p className="mt-1 text-sm">Start tracking as users engage with features</p>
          </div>
        ) : (
          <ResponsiveContainer width="100%" height={300}>
            <BarChart data={formattedData} layout="horizontal">
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis type="number" stroke="#6b7280" tick={{ fill: '#9ca3af' }} />
              <YAxis type="category" dataKey="name" stroke="#6b7280" tick={{ fill: '#9ca3af' }} width={120} />
              <Tooltip
                contentStyle={{
                  backgroundColor: '#1a1a1a',
                  border: '1px solid #374151',
                  borderRadius: '8px',
                  color: '#fff',
                }}
                cursor={{ fill: 'rgba(59, 130, 246, 0.1)' }}
              />
              <Bar dataKey="count" fill="#3b82f6" radius={[0, 4, 4, 0]} name="Usage Count" />
            </BarChart>
          </ResponsiveContainer>
        )}
      </div>
    </div>
  );
}
