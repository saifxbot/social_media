'use client';

import { useEffect, useState } from 'react';
import {
  ArrowLeft,
  AlertTriangle,
  User,
  Shield,
  CheckCircle,
  XCircle,
  Flag,
  ArrowUpCircle,
} from 'lucide-react';
import { useToast } from '@/hooks/useToast';

interface ReviewPanelProps {
  item: {
    caseId?: number | null;
    targetId?: string | number;
    type?: string;
    preview?: string;
    contentAuthor?: string;
    thumbnail?: string;
    reportCount?: number;
    priority?: string;
    createdAt?: string;
    flaggedReason?: string;
  } | null;
  onBack: () => void;
}

const TYPE_TO_TARGET: Record<string, string> = {
  videos: 'VIDEO',
  comments: 'COMMENT',
  posts: 'POST',
  channels: 'CHANNEL',
  video_comments: 'VIDEO_COMMENT',
  marketplace: 'MARKETPLACE_LISTING',
  users: 'USER',
};

const OUTCOMES = [
  { id: 'NO_VIOLATION', label: 'No Violation / Dismiss', icon: CheckCircle, className: 'bg-green-600 hover:bg-green-700' },
  { id: 'CONTENT_HIDE', label: 'Hide Content', icon: Flag, className: 'bg-yellow-600 hover:bg-yellow-700' },
  { id: 'CONTENT_REMOVAL', label: 'Remove Content', icon: XCircle, className: 'bg-red-600 hover:bg-red-700' },
  { id: 'ESCALATION', label: 'Escalate', icon: ArrowUpCircle, className: 'bg-purple-600 hover:bg-purple-700' },
  { id: 'TEMPORARY_SUSPENSION', label: 'Suspend Author', icon: AlertTriangle, className: 'bg-orange-600 hover:bg-orange-700' },
  { id: 'PERMANENT_BAN', label: 'Ban Author', icon: Shield, className: 'bg-red-800 hover:bg-red-900' },
] as const;

export function ReviewPanel({ item, onBack }: ReviewPanelProps) {
  const { showToast } = useToast();
  const [caseId, setCaseId] = useState<number | null>(item?.caseId ?? null);
  const [loading, setLoading] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [notes, setNotes] = useState('');
  const [policyReason, setPolicyReason] = useState(item?.flaggedReason || 'OTHER');
  const [pendingOutcome, setPendingOutcome] = useState<string | null>(null);
  const [modCase, setModCase] = useState<any>(null);
  const [target, setTarget] = useState<any>(null);
  const [violations, setViolations] = useState<any[]>([]);

  useEffect(() => {
    let cancelled = false;

    async function load() {
      setLoading(true);
      try {
        let id = item?.caseId ?? null;

        if (!id && item?.targetId != null && item?.type) {
          const targetType = TYPE_TO_TARGET[item.type] || item.type;
          const res = await fetch('/api/admin/reports', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ targetType, targetId: String(item.targetId) }),
          });
          const json = await res.json();
          if (res.ok && json.case?.id) id = json.case.id;
        }

        if (!id) {
          if (!cancelled) setLoading(false);
          return;
        }

        setCaseId(id);
        const res = await fetch(`/api/admin/reports/${id}`);
        const json = await res.json();
        if (!res.ok) throw new Error(json.error || 'Failed to load case');
        if (cancelled) return;
        setModCase(json.case);
        setTarget(json.target);
        setViolations(json.violations || []);
        const topReason = json.case?.reports?.[0]?.reason;
        if (topReason) setPolicyReason(topReason);
      } catch (err: any) {
        showToast({ type: 'error', title: err.message || 'Failed to load case' });
      } finally {
        if (!cancelled) setLoading(false);
      }
    }

    void load();
    return () => {
      cancelled = true;
    };
  }, [item?.caseId, item?.targetId, item?.type, showToast]);

  const claim = async () => {
    if (!caseId) return;
    const res = await fetch('/api/admin/reports', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ action: 'CLAIM', caseId }),
    });
    const json = await res.json();
    if (res.ok) {
      showToast({ type: 'success', title: 'Case claimed' });
      setModCase((c: any) => ({ ...c, ...json.case }));
    } else {
      showToast({ type: 'error', title: json.error || 'Claim failed' });
    }
  };

  const confirmDecision = async () => {
    if (!caseId || !pendingOutcome) return;
    setSubmitting(true);
    try {
      const res = await fetch(`/api/admin/reports/${caseId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          outcome: pendingOutcome,
          policyReason: policyReason || 'OTHER',
          note: notes || undefined,
          suspensionDays: 7,
        }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Decision failed');
      showToast({ type: 'success', title: `Recorded: ${pendingOutcome}` });
      setPendingOutcome(null);
      if (pendingOutcome === 'ESCALATION') {
        setModCase(json.case);
      } else {
        onBack();
      }
    } catch (err: any) {
      showToast({ type: 'error', title: err.message || 'Decision failed' });
    } finally {
      setSubmitting(false);
    }
  };

  if (!item) {
    return <div className="p-6 text-center text-gray-500">No item selected</div>;
  }

  if (loading) {
    return <div className="p-6 text-sm text-gray-400">Loading case…</div>;
  }

  if (!caseId || !modCase) {
    return (
      <div className="space-y-4 p-6">
        <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white">
          <ArrowLeft className="h-5 w-5" /> Back to Queue
        </button>
        <p className="text-sm text-red-400">No open moderation case found for this target.</p>
      </div>
    );
  }

  const reports = modCase.reports || [];
  const preview = target?.preview ?? item.preview;
  const author = target?.contentAuthor ?? item.contentAuthor;
  const thumbnail = target?.thumbnail ?? item.thumbnail;

  return (
    <div className="space-y-6 p-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <button onClick={onBack} className="flex items-center gap-2 text-gray-400 hover:text-white">
          <ArrowLeft className="h-5 w-5" />
          <span>Back to Queue</span>
        </button>
        <div className="flex items-center gap-2 text-xs text-gray-400">
          <span className="rounded bg-gray-800 px-2 py-1 font-mono">Case #{caseId}</span>
          <span className="rounded bg-gray-800 px-2 py-1">{modCase.status}</span>
          {modCase.assignedModerator ? (
            <span>Assigned: @{modCase.assignedModerator.username}</span>
          ) : (
            <button
              type="button"
              onClick={() => void claim()}
              className="rounded-lg bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500">
              Claim case
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        <div className="space-y-6 lg:col-span-2">
          <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111111]">
            <div className="flex items-center justify-between border-b border-gray-800 p-4">
              <h3 className="text-white">Content Preview</h3>
              <span className="rounded-full bg-red-600/20 px-3 py-1 text-xs text-red-400">
                {reports.length} Reports
              </span>
            </div>
            <div className="space-y-3 p-6">
              {thumbnail && (
                <img src={thumbnail} alt="" className="aspect-video w-full rounded-lg object-cover bg-black" />
              )}
              <div>
                <p className="text-sm text-gray-500">Author</p>
                <p className="text-white">{author}</p>
              </div>
              <div>
                <p className="text-sm text-gray-500">Content</p>
                <p className="whitespace-pre-wrap text-white">{preview}</p>
              </div>
              <div className="grid grid-cols-2 gap-4 border-t border-gray-800 pt-3 text-sm">
                <div>
                  <p className="text-gray-500">Type</p>
                  <p className="text-white">{modCase.targetType}</p>
                </div>
                <div>
                  <p className="text-gray-500">Status</p>
                  <p className="text-white">{target?.moderationStatus ?? '—'}</p>
                </div>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-800 bg-[#111111]">
            <div className="border-b border-gray-800 p-4">
              <h3 className="text-white">Reports</h3>
            </div>
            <div className="space-y-3 p-4">
              {reports.length === 0 ? (
                <p className="text-sm text-gray-500">No reports linked</p>
              ) : (
                reports.map((report: any) => (
                  <div key={report.id} className="rounded-lg border border-gray-800 bg-[#1a1a1a] p-4">
                    <div className="mb-2 flex items-start justify-between gap-2">
                      <div className="flex items-center gap-2">
                        <AlertTriangle className="h-4 w-4 text-yellow-500" />
                        <span className="text-white">@{report.reporter?.username ?? 'unknown'}</span>
                      </div>
                      <span className="text-xs text-gray-500">
                        {report.createdAt ? new Date(report.createdAt).toLocaleString() : ''}
                      </span>
                    </div>
                    <p className="text-sm text-red-400">{report.reason}</p>
                    {report.description && <p className="mt-1 text-sm text-gray-400">{report.description}</p>}
                  </div>
                ))
              )}
            </div>
          </div>

          <div className="rounded-xl border border-gray-800 bg-[#111111] p-4 space-y-3">
            <h3 className="text-white">Decision</h3>
            <div>
              <label className="mb-1 block text-xs text-gray-400">Policy reason</label>
              <input
                value={policyReason}
                onChange={(e) => setPolicyReason(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
              />
            </div>
            <textarea
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder="Moderator notes (optional)"
              className="min-h-[100px] w-full resize-none rounded-lg border border-gray-700 bg-[#1a1a1a] px-4 py-3 text-white"
            />
            <div className="grid grid-cols-2 gap-2">
              {OUTCOMES.map((o) => {
                const Icon = o.icon;
                const hideForUser = modCase.targetType === 'USER' && (o.id === 'CONTENT_HIDE' || o.id === 'CONTENT_REMOVAL');
                if (hideForUser) return null;
                return (
                  <button
                    key={o.id}
                    type="button"
                    onClick={() => setPendingOutcome(o.id)}
                    className={`flex items-center justify-center gap-2 rounded-lg px-4 py-3 text-sm text-white ${o.className}`}>
                    <Icon className="h-4 w-4" />
                    {o.label}
                  </button>
                );
              })}
            </div>
          </div>
        </div>

        <div className="space-y-6">
          <div className="rounded-xl border border-gray-800 bg-[#111111]">
            <div className="border-b border-gray-800 p-4">
              <h3 className="text-white">Author</h3>
            </div>
            <div className="space-y-3 p-4">
              <div className="flex items-center gap-3">
                <div className="flex h-10 w-10 items-center justify-center rounded-full bg-emerald-600/30">
                  <User className="h-5 w-5 text-emerald-400" />
                </div>
                <div>
                  <p className="text-white">{author}</p>
                  {target?.memberSince && (
                    <p className="text-xs text-gray-500">
                      Member since {new Date(target.memberSince).toLocaleDateString()}
                    </p>
                  )}
                </div>
              </div>
              {target?.stats && (
                <div className="space-y-1 border-t border-gray-800 pt-3 text-sm">
                  <div className="flex justify-between">
                    <span className="text-gray-500">Posts</span>
                    <span className="text-white">{target.stats.posts}</span>
                  </div>
                  <div className="flex justify-between">
                    <span className="text-gray-500">Followers</span>
                    <span className="text-white">{target.stats.followers}</span>
                  </div>
                </div>
              )}
              <div className="flex justify-between text-sm">
                <span className="text-gray-500">Account status</span>
                <span className="text-white">
                  {target?.ownerModerationStatus ?? target?.moderationStatus ?? '—'}
                </span>
              </div>
            </div>
          </div>

          <div className="rounded-xl border border-gray-800 bg-[#111111]">
            <div className="border-b border-gray-800 p-4">
              <h3 className="text-white">Violation History</h3>
            </div>
            <div className="space-y-3 p-4">
              {violations.length === 0 ? (
                <p className="text-sm text-gray-500">No prior violations</p>
              ) : (
                violations.map((v) => (
                  <div key={v.id} className="flex gap-3 border-b border-gray-800 pb-3 last:border-0">
                    <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-red-600/20">
                      <Shield className="h-4 w-4 text-red-400" />
                    </div>
                    <div>
                      <p className="text-sm text-white">{v.actionTaken}</p>
                      <p className="text-xs text-gray-500">{v.reason}</p>
                      <p className="text-xs text-gray-600">{new Date(v.createdAt).toLocaleString()}</p>
                    </div>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>

      {pendingOutcome && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-gray-800 bg-[#111111] p-6">
            <h3 className="mb-2 text-lg text-white">Confirm {pendingOutcome}</h3>
            <p className="mb-6 text-sm text-gray-400">
              Policy reason: <span className="text-white">{policyReason}</span>
            </p>
            <div className="flex gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={() => setPendingOutcome(null)}
                className="flex-1 rounded-lg bg-[#1a1a1a] px-4 py-2 text-white">
                Cancel
              </button>
              <button
                type="button"
                disabled={submitting}
                onClick={() => void confirmDecision()}
                className="flex-1 rounded-lg bg-blue-600 px-4 py-2 text-white hover:bg-blue-700 disabled:opacity-50">
                {submitting ? 'Saving…' : 'Confirm'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
