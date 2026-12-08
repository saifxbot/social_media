'use client';

interface VideoRow {
  id: number;
  title: string;
  category: string;
  duration: number;
  views: number;
  avgCompletionRate: number;
  engagementRate: number;
}

function formatDuration(sec: number) {
  if (!sec) return '—';
  const m = Math.floor(sec / 60);
  const s = sec % 60;
  return m >= 60 ? `${Math.floor(m / 60)}h ${m % 60}m` : `${m}m ${s}s`;
}

function pct(n: number) {
  return `${Math.round(n * 100)}%`;
}

function CompletionBar({ value }: { value: number }) {
  const pctVal = Math.round(value * 100);
  const color = pctVal >= 70 ? '#10b981' : pctVal >= 40 ? '#f59e0b' : '#ef4444';
  return (
    <div className="flex items-center gap-2">
      <div className="h-1.5 w-20 overflow-hidden rounded-full bg-gray-700">
        <div className="h-full rounded-full" style={{ width: `${pctVal}%`, backgroundColor: color }} />
      </div>
      <span className="text-xs text-gray-300">{pct(value)}</span>
    </div>
  );
}

function VideoTable({ title, videos, accent }: { title: string; videos: VideoRow[]; accent: string }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-5">
        <h4 className="font-semibold text-white">
          <span className={accent}>{title}</span>
        </h4>
      </div>
      {videos.length === 0 ? (
        <div className="flex h-40 items-center justify-center text-gray-500 text-sm">No data yet</div>
      ) : (
        <div className="divide-y divide-gray-800">
          {videos.map((v, i) => (
            <div key={v.id} className="flex items-center gap-3 px-5 py-3">
              <span className="w-5 shrink-0 text-xs text-gray-600">{i + 1}</span>
              <div className="min-w-0 flex-1">
                <p className="truncate text-sm text-white">{v.title}</p>
                <p className="text-xs text-gray-500">
                  {v.category.replace(/_/g, ' ')} · {formatDuration(v.duration)} · {v.views.toLocaleString()} views
                </p>
              </div>
              <CompletionBar value={v.avgCompletionRate} />
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

interface Props {
  topVideos: VideoRow[];
  bottomVideos: VideoRow[];
}

export function CompletionRateTable({ topVideos, bottomVideos }: Props) {
  return (
    <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
      <VideoTable title="Top 10 — Highest Completion" videos={topVideos} accent="text-green-400" />
      <VideoTable title="Bottom 10 — Lowest Completion" videos={bottomVideos} accent="text-red-400" />
    </div>
  );
}
