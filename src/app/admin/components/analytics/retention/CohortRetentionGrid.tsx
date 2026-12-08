'use client';

interface CohortRow {
  cohortWeek: string;
  cohortSize: number;
  d1Rate: number | null;
  d7Rate: number | null;
  d30Rate: number | null;
}

function heatColor(pct: number | null) {
  if (pct === null) return 'text-gray-500';
  if (pct >= 50) return 'bg-green-500/20 text-green-300';
  if (pct >= 20) return 'bg-yellow-500/20 text-yellow-300';
  if (pct > 0) return 'bg-red-500/20 text-red-300';
  return 'text-gray-600';
}

function Cell({ pct }: { pct: number | null }) {
  return (
    <td className={`px-4 py-2 text-center text-sm font-medium tabular-nums ${heatColor(pct)}`}>
      {pct === null ? 'Collecting' : `${pct}%`}
    </td>
  );
}

export function CohortRetentionGrid({ data }: { data: CohortRow[] }) {
  return (
    <div className="rounded-xl border border-gray-800 bg-[#111111] shadow-lg">
      <div className="border-b border-gray-800 p-6">
        <h3 className="text-lg font-semibold text-white">Rolling Retention</h3>
        <p className="mt-1 text-sm text-gray-500">
          Share of a signup cohort with a session on or after Day 1, 7, or 30. Recent cohorts show Collecting until the
          full week matures.
        </p>
      </div>
      <div className="overflow-x-auto p-2">
        {data.length === 0 ? (
          <div className="flex h-40 items-center justify-center text-sm text-gray-500">No cohort data yet</div>
        ) : (
          <table className="w-full">
            <thead>
              <tr className="text-xs uppercase tracking-wider text-gray-500">
                <th className="px-4 py-3 text-left">Signup week</th>
                <th className="px-4 py-3 text-center">Cohort size</th>
                <th className="px-4 py-3 text-center">Day 1+</th>
                <th className="px-4 py-3 text-center">Day 7+</th>
                <th className="px-4 py-3 text-center">Day 30+</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/50">
              {data.map((row) => (
                <tr key={row.cohortWeek} className="hover:bg-white/[0.02]">
                  <td className="px-4 py-2 text-sm text-gray-300">{row.cohortWeek}</td>
                  <td className="px-4 py-2 text-center text-sm text-gray-400">{row.cohortSize.toLocaleString()}</td>
                  <Cell pct={row.d1Rate} />
                  <Cell pct={row.d7Rate} />
                  <Cell pct={row.d30Rate} />
                </tr>
              ))}
            </tbody>
          </table>
        )}
      </div>
      <div className="flex gap-4 border-t border-gray-800 px-6 py-3 text-xs text-gray-500">
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-green-500" /> ≥ 50%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-yellow-500" /> 20–49%
        </span>
        <span className="flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-red-500" /> &lt; 20%
        </span>
      </div>
    </div>
  );
}
