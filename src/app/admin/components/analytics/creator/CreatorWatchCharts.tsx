'use client';

import { Area, AreaChart, Bar, BarChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import type { CreatorWatchDay } from '@/lib/analytics/creator-watch-trend';

interface CreatorWatchChartsProps {
  trend: CreatorWatchDay[] | null;
  creators: Array<{ channelId: number; handle: string; watchHours30d: number }>;
}

export function CreatorWatchCharts({ trend, creators }: CreatorWatchChartsProps) {
  const daily = trend?.map((day) => ({ date: day.date, watchHours: day.watchSeconds / 3600 })) ?? [];
  const topCreators = [...creators]
    .sort((a, b) => b.watchHours30d - a.watchHours30d)
    .slice(0, 10)
    .map((creator) => ({ ...creator, label: `@${creator.handle}` }));

  return (
    <div className="grid grid-cols-1 gap-6 xl:grid-cols-2">
      <section className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="border-b border-gray-800 p-6">
          <h2 className="text-lg font-semibold text-white">Daily watch hours</h2>
          <p className="mt-1 text-sm text-gray-500">Last 30 UTC days · public ready videos on active channels</p>
        </div>
        <div className="p-6">
          {!trend ? (
            <p className="py-12 text-center text-sm text-gray-400">Trend requires the updated Creator API</p>
          ) : daily.every((day) => day.watchHours === 0) ? (
            <p className="py-12 text-center text-sm text-gray-400">No watch time recorded in this window</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <AreaChart data={daily}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis dataKey="date" stroke="#9ca3af" tickFormatter={(value: string) => value.slice(5)} />
                <YAxis stroke="#9ca3af" tickFormatter={(value: number) => value.toFixed(0)} />
                <Tooltip
                  contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', color: '#fff' }}
                  formatter={(value) => [`${Number(value).toFixed(2)} h`, 'Watch hours']}
                />
                <Area dataKey="watchHours" stroke="#10b981" fill="#10b981" fillOpacity={0.15} strokeWidth={2} />
              </AreaChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>

      <section className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
        <div className="border-b border-gray-800 p-6">
          <h2 className="text-lg font-semibold text-white">Top creators by watch hours</h2>
          <p className="mt-1 text-sm text-gray-500">Up to 10 creators from the leaderboard · last 30 days</p>
        </div>
        <div className="p-6">
          {topCreators.length === 0 ? (
            <p className="py-12 text-center text-sm text-gray-400">No creator watch-time data yet</p>
          ) : (
            <ResponsiveContainer width="100%" height={300}>
              <BarChart data={topCreators} layout="vertical" margin={{ left: 24, right: 8 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="#1f2937" />
                <XAxis type="number" stroke="#9ca3af" allowDecimals={false} />
                <YAxis type="category" dataKey="label" width={150} stroke="#9ca3af" />
                <Tooltip contentStyle={{ backgroundColor: '#1a1a1a', border: '1px solid #374151', color: '#fff' }} />
                <Bar dataKey="watchHours30d" name="Watch hours" fill="#3b82f6" radius={[0, 4, 4, 0]} />
              </BarChart>
            </ResponsiveContainer>
          )}
        </div>
      </section>
    </div>
  );
}
