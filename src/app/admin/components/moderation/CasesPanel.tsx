'use client';

import { useCallback, useEffect, useState } from 'react';
import { RefreshCw, UserCheck, Eye } from 'lucide-react';
import { useToast } from '@/hooks/useToast';

type CaseRow = {
  id: number;
  targetType: string;
  targetId: string;
  status: string;
  priorityScore: number;
  reportCount: number;
  isOverdue?: boolean;
  createdAt: string;
  assignedModerator?: { id: string; username: string; name: string | null } | null;
  reports?: Array<{ reason: string }>;
};

const STATUS_FILTERS = ['', 'NEW', 'UNDER_REVIEW', 'ESCALATED'] as const;

const TYPE_TO_TAB: Record<string, string> = {
  VIDEO: 'videos',
  COMMENT: 'comments',
  POST: 'posts',
  CHANNEL: 'channels',
  VIDEO_COMMENT: 'video_comments',
  MARKETPLACE_LISTING: 'marketplace',
  USER: 'users',
};

interface CasesPanelProps {
  onOpenCase: (item: {
    caseId: number;
    targetId: string;
    type: string;
    flaggedReason?: string;
    reportCount?: number;
  }) => void;
}

export function CasesPanel({ onOpenCase }: CasesPanelProps) {
  const { showToast } = useToast();
  const [status, setStatus] = useState<string>('');
  const [assignedTo, setAssignedTo] = useState<'' | 'me'>('');
  const [cases, setCases] = useState<CaseRow[]>([]);
  const [loading, setLoading] = useState(true);
  const [busyId, setBusyId] = useState<number | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({ limit: '50' });
      if (status) params.set('status', status);
      if (assignedTo) params.set('assignedTo', assignedTo);
      const res = await fetch(`/api/admin/reports?${params}`);
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to load cases');
      setCases(json.cases || []);
    } catch (err: any) {
      showToast({ type: 'error', title: err.message || 'Failed to load cases' });
    } finally {
      setLoading(false);
    }
  }, [status, assignedTo, showToast]);

  useEffect(() => {
    void load();
  }, [load]);

  const claim = async (caseId: number) => {
    setBusyId(caseId);
    try {
      const res = await fetch('/api/admin/reports', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'CLAIM', caseId }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Claim failed');
      showToast({ type: 'success', title: `Claimed case #${caseId}` });
      await load();
    } catch (err: any) {
      showToast({ type: 'error', title: err.message || 'Claim failed' });
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center gap-2">
        {STATUS_FILTERS.map((s) => (
          <button
            key={s || 'all'}
            type="button"
            onClick={() => setStatus(s)}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
              status === s ? 'bg-emerald-600 text-white' : 'bg-[#1a1a1a] text-gray-400 hover:text-white'
            }`}>
            {s || 'Open'}
          </button>
        ))}
        <button
          type="button"
          onClick={() => setAssignedTo(assignedTo === 'me' ? '' : 'me')}
          className={`rounded-lg px-3 py-1.5 text-xs font-semibold ${
            assignedTo === 'me' ? 'bg-blue-600 text-white' : 'bg-[#1a1a1a] text-gray-400'
          }`}>
          Assigned to me
        </button>
        <button
          type="button"
          onClick={() => void load()}
          className="ml-auto rounded-lg border border-gray-800 bg-[#161616] p-2 text-gray-300">
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      <div className="overflow-x-auto rounded-xl border border-gray-800">
        <table className="w-full text-left text-sm">
          <thead className="bg-[#161616] text-xs uppercase text-gray-500">
            <tr>
              <th className="px-4 py-3">Case</th>
              <th className="px-4 py-3">Target</th>
              <th className="px-4 py-3">Reports</th>
              <th className="px-4 py-3">Priority</th>
              <th className="px-4 py-3">Assignee</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3 text-right">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800">
            {loading ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  Loading…
                </td>
              </tr>
            ) : cases.length === 0 ? (
              <tr>
                <td colSpan={7} className="px-4 py-8 text-center text-gray-500">
                  No cases match these filters
                </td>
              </tr>
            ) : (
              cases.map((c) => (
                <tr key={c.id} className="hover:bg-[#151515]">
                  <td className="px-4 py-3 font-mono text-emerald-400">#{c.id}</td>
                  <td className="px-4 py-3 text-gray-300">
                    {c.targetType} · <span className="font-mono text-xs">{c.targetId}</span>
                    {c.isOverdue && (
                      <span className="ml-2 rounded bg-red-950 px-1.5 py-0.5 text-[10px] text-red-400">Overdue</span>
                    )}
                  </td>
                  <td className="px-4 py-3 text-white">{c.reportCount}</td>
                  <td className="px-4 py-3 text-gray-300">{c.priorityScore}</td>
                  <td className="px-4 py-3 text-gray-400">
                    {c.assignedModerator ? `@${c.assignedModerator.username}` : '—'}
                  </td>
                  <td className="px-4 py-3">
                    <span className="rounded bg-gray-800 px-2 py-0.5 text-xs text-gray-300">{c.status}</span>
                  </td>
                  <td className="px-4 py-3">
                    <div className="flex justify-end gap-2">
                      {!c.assignedModerator && (
                        <button
                          type="button"
                          disabled={busyId === c.id}
                          onClick={() => void claim(c.id)}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#1a1a1a] px-2 py-1.5 text-xs text-emerald-400 hover:bg-emerald-950"
                          title="Claim">
                          <UserCheck className="h-3.5 w-3.5" /> Claim
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() =>
                          onOpenCase({
                            caseId: c.id,
                            targetId: c.targetId,
                            type: TYPE_TO_TAB[c.targetType] || c.targetType.toLowerCase(),
                            flaggedReason: c.reports?.[0]?.reason,
                            reportCount: c.reportCount,
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-blue-600/20 px-2 py-1.5 text-xs text-blue-400 hover:bg-blue-600/30"
                        title="Open">
                        <Eye className="h-3.5 w-3.5" /> Open
                      </button>
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}
