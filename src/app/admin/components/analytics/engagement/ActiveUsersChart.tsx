'use client';

import { CartesianGrid, Legend, Line, LineChart, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';

export interface ActiveUserTrendPoint {
  date: string;
  dau: number;
  wau: number;
  mau: number;
}

export function ActiveUsersChart({ data }: { data: ActiveUserTrendPoint[] }) {
  return (
    <section id="active-user-trends" className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h2 className="text-lg font-semibold text-white">Active users over time</h2>
        <p className="mt-1 text-sm text-gray-500">
          Distinct users with a session; daily and rolling 7/30-day UTC windows
        </p>
      </div>
      <div className="p-6">
        {data.length === 0 ? (
          <p className="py-12 text-center text-gray-400">No active-user trend data available</p>
        ) : (
          <ResponsiveContainer width="100%" height={320}>
            <LineChart data={data}>
              <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
              <XAxis dataKey="date" stroke="#9ca3af" tickFormatter={(value: string) => value.slice(5)} />
              <YAxis stroke="#9ca3af" allowDecimals={false} />
              <Tooltip contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', color: '#fff' }} />
              <Legend />
              <Line dataKey="dau" name="DAU" stroke="#10b981" strokeWidth={2} dot={false} />
              <Line dataKey="wau" name="WAU" stroke="#3b82f6" strokeWidth={2} dot={false} />
              <Line dataKey="mau" name="MAU" stroke="#a855f7" strokeWidth={2} dot={false} />
            </LineChart>
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
