'use client';

interface CreatorRow {
  channelId: number;
  name: string;
  handle: string;
  avatar: string | null;
  subscriberCount: number;
  videoCount: number;
  totalViews: number;
  watchHours30d: number;
  avgAttentionScore: number;
  avgCompletionRate: number;
  rpmCents: number;
}

function ScoreBar({ value, color = '#3b82f6' }: { value: number; color?: string }) {
  const pct = Math.round(value * 100);
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-16 overflow-hidden rounded-full bg-gray-700">
        <div className="h-full rounded-full" style={{ width: `${pct}%`, backgroundColor: color }} />
      </div>
      <span className="text-xs tabular-nums text-gray-300">{(value).toFixed(2)}</span>
    </div>
  );
}

export function CreatorLeaderboardTable({ creators }: { creators: CreatorRow[] }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Creator Leaderboard</h3>
        <p className="mt-1 text-sm text-gray-500">Ranked by attention score — top 30 active channels</p>
      </div>
      {creators.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-sm text-gray-500">No creator data yet</div>
      ) : (
        <div className="overflow-x-auto">
          <table className="w-full text-sm">
            <thead>
              <tr className="border-b border-gray-800 text-xs uppercase tracking-wider text-gray-500">
                <th className="px-4 py-3 text-left">#</th>
                <th className="px-4 py-3 text-left">Channel</th>
                <th className="px-4 py-3 text-right">Subscribers</th>
                <th className="px-4 py-3 text-right">Total Views</th>
                <th className="px-4 py-3 text-right">Watch Hours (30d)</th>
                <th className="px-4 py-3 text-left">Attention Score</th>
                <th className="px-4 py-3 text-left">Completion Rate</th>
                <th className="px-4 py-3 text-right">RPM</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/50">
              {creators.map((c, i) => (
                <tr key={c.channelId} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-3 text-gray-600">{i + 1}</td>
                  <td className="px-4 py-3">
                    <div className="flex items-center gap-2">
                      {c.avatar ? (
                        <img src={c.avatar} alt="" className="h-7 w-7 rounded-full object-cover" />
                      ) : (
                        <div className="flex h-7 w-7 items-center justify-center rounded-full bg-gray-700 text-xs text-gray-400">
                          {c.name[0]}
                        </div>
                      )}
                      <div>
                        <p className="font-medium text-white">{c.name}</p>
                        <p className="text-xs text-gray-500">@{c.handle}</p>
                      </div>
                    </div>
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-300">
                    {c.subscriberCount.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-300">
                    {c.totalViews.toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right tabular-nums text-gray-300">
                    {c.watchHours30d.toLocaleString()}h
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBar value={c.avgAttentionScore} color="#3b82f6" />
                  </td>
                  <td className="px-4 py-3">
                    <ScoreBar value={c.avgCompletionRate} color="#10b981" />
                  </td>
                  <td className="px-4 py-3 text-right text-gray-500 text-xs">—</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </div>
  );
}
