import { useState, useEffect } from 'react';
import { RotateCcw, CheckCircle2, XCircle, AlertCircle, RefreshCw, Eye } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

interface AppealsManagementProps {
  userRole: StaffRole;
}

export function AppealsManagement({ userRole }: AppealsManagementProps) {
  const [appeals, setAppeals] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [selectedAppeal, setSelectedAppeal] = useState<any | null>(null);
  const [reviewDecision, setReviewDecision] = useState<'UPHELD' | 'MODIFIED' | 'REVERSED'>('UPHELD');
  const [reviewReason, setReviewReason] = useState('');
  const [reviewNotes, setReviewNotes] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchAppeals = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/appeals');
      const json = await res.json();
      if (res.ok) {
        setAppeals(json.appeals || []);
      }
    } catch (err) {
      console.error('Failed to fetch appeals:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAppeals();
  }, []);

  const handleResolveAppeal = async () => {
    if (!selectedAppeal || !reviewReason.trim()) return;
    setSubmitting(true);
    setStatusMessage(null);

    try {
      const res = await fetch(`/api/admin/appeals/${selectedAppeal.id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          decision: reviewDecision,
          reviewReason,
          reviewNotes,
        }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Appeal #${selectedAppeal.id} decision (${reviewDecision}) recorded successfully.`);
        setSelectedAppeal(null);
        setReviewReason('');
        setReviewNotes('');
        fetchAppeals();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <RotateCcw className="h-5 w-5 text-emerald-400" />
            Appeals Queue & Resolution (Screen 9)
          </h2>
          <p className="text-xs text-gray-400">Review user appeals against content removal, account restriction, or suspension</p>
        </div>
        <button
          onClick={fetchAppeals}
          className="p-2 rounded-lg bg-[#161616] border border-gray-800 text-gray-300 hover:text-white"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
        </button>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* Appeals List Table */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-gray-400 font-semibold border-b border-gray-800">
              <tr>
                <th className="px-4 py-3">Appeal ID</th>
                <th className="px-4 py-3">User</th>
                <th className="px-4 py-3">User Explanation</th>
                <th className="px-4 py-3">Status</th>
                <th className="px-4 py-3">Reviewer</th>
                <th className="px-4 py-3">Submitted At</th>
                <th className="px-4 py-3 text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {appeals.length > 0 ? (
                appeals.map((app) => (
                  <tr key={app.id} className="hover:bg-[#161616]/60 transition">
                    <td className="px-4 py-3 font-mono text-emerald-400">#{app.id}</td>
                    <td className="px-4 py-3 font-medium text-white">
                      {app.user?.username || app.user?.name || app.userId}
                    </td>
                    <td className="px-4 py-3 max-w-xs truncate text-gray-400">{app.userExplanation}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        app.status === 'SUBMITTED' ? 'bg-amber-950 text-amber-400 border border-amber-800' :
                        app.status === 'REVERSED' ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' :
                        'bg-gray-800 text-gray-300'
                      }`}>
                        {app.status}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-gray-400">{app.reviewer?.username || '-'}</td>
                    <td className="px-4 py-3 text-gray-400 font-mono text-[11px]">
                      {new Date(app.createdAt).toLocaleString()}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        onClick={() => setSelectedAppeal(app)}
                        className="px-3 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold flex items-center gap-1.5 ml-auto"
                      >
                        <Eye className="h-3.5 w-3.5" />
                        Review
                      </button>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No active user appeals found in queue.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Review Modal */}
      {selectedAppeal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-lg rounded-xl border border-gray-800 bg-[#141414] p-6 space-y-4 shadow-2xl">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h3 className="font-bold text-white text-sm">Review Appeal #{selectedAppeal.id}</h3>
              <button onClick={() => setSelectedAppeal(null)} className="text-gray-400 hover:text-white">&times;</button>
            </div>

            <div className="space-y-2 text-xs">
              <div className="rounded-lg bg-[#1a1a1a] p-3 border border-gray-800 space-y-1">
                <p className="text-gray-400 font-semibold">User Statement:</p>
                <p className="text-gray-200">{selectedAppeal.userExplanation}</p>
              </div>
            </div>

            {/* Decision choice */}
            <div className="space-y-3">
              <label className="text-xs font-semibold text-gray-300 block">Appeal Decision Outcome:</label>
              <div className="grid grid-cols-3 gap-2">
                {[
                  { id: 'UPHELD', label: 'Uphold Decision', color: 'bg-red-950 border-red-800 text-red-400' },
                  { id: 'MODIFIED', label: 'Modify Action', color: 'bg-amber-950 border-amber-800 text-amber-400' },
                  { id: 'REVERSED', label: 'Reverse Decision', color: 'bg-emerald-950 border-emerald-800 text-emerald-400' },
                ].map((opt) => (
                  <button
                    key={opt.id}
                    onClick={() => setReviewDecision(opt.id as any)}
                    className={`px-3 py-2 rounded-lg border text-xs font-bold transition ${
                      reviewDecision === opt.id ? `${opt.color} ring-1 ring-emerald-500` : 'border-gray-800 bg-[#181818] text-gray-400'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-300 block mb-1">Policy Reason (Required):</label>
                <input
                  type="text"
                  value={reviewReason}
                  onChange={(e) => setReviewReason(e.target.value)}
                  placeholder="e.g. Evidence verified, account restriction reversed under appeal policy"
                  className="w-full rounded-lg border border-gray-800 bg-[#1a1a1a] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="text-xs font-semibold text-gray-300 block mb-1">Internal Notes:</label>
                <textarea
                  value={reviewNotes}
                  onChange={(e) => setReviewNotes(e.target.value)}
                  placeholder="Moderator rationale and additional notes"
                  rows={2}
                  className="w-full rounded-lg border border-gray-800 bg-[#1a1a1a] px-3 py-2 text-xs text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>
            </div>

            <div className="flex justify-end gap-3 pt-2">
              <button
                onClick={() => setSelectedAppeal(null)}
                className="px-4 py-2 bg-gray-800 text-gray-300 rounded-lg text-xs font-semibold hover:bg-gray-700"
              >
                Cancel
              </button>
              <button
                disabled={submitting || !reviewReason.trim()}
                onClick={handleResolveAppeal}
                className="px-4 py-2 bg-emerald-600 text-white rounded-lg text-xs font-semibold hover:bg-emerald-500 disabled:opacity-50"
              >
                {submitting ? 'Recording...' : 'Submit Appeal Decision'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
