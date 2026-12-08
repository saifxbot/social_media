import { useState, useEffect } from 'react';
import { X, Eye, EyeOff, Shield, Trash2, CheckCircle, AlertTriangle, FileText, Video, MessageSquare, History } from 'lucide-react';
import { CONTENT_MODERATION_REASONS, REMOVAL_TYPES } from '@/constants/reasons';
import { useToast } from '@/hooks/useToast';

interface ContentDetailProps {
  type: string;
  id: string;
  userRole: string;
  onClose: () => void;
  onRefresh: () => void;
}

export function ContentDetail({ type, id, userRole, onClose, onRefresh }: ContentDetailProps) {
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);
  const [revealMedia, setRevealMedia] = useState(false);

  // Moderation form
  const [selectedReason, setSelectedReason] = useState<string>(CONTENT_MODERATION_REASONS[0].id);
  const [selectedRemovalType, setSelectedRemovalType] = useState<string>(REMOVAL_TYPES[0].id);
  const [note, setNote] = useState('');

  // Video flags
  const [isAgeRestricted, setIsAgeRestricted] = useState(false);
  const [isCommentsDisabled, setIsCommentsDisabled] = useState(false);
  const [isSensitive, setIsSensitive] = useState(false);
  // Last values loaded from the server, to tell whether the checkboxes have unsaved edits.
  const [savedFlags, setSavedFlags] = useState({ isAgeRestricted: false, isCommentsDisabled: false, isSensitive: false });
  const [settingsSaving, setSettingsSaving] = useState(false);

  const { showToast } = useToast();

  const isSuperAdmin = userRole.toLowerCase() === 'super_admin' || userRole.toLowerCase() === 'admin';
  const isModerator = isSuperAdmin || userRole.toLowerCase() === 'moderator';

  const fetchContentDetail = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/content/${type}/${id}`, {
        headers: { 'x-admin-role': userRole },
      });
      if (!res.ok) throw new Error('Failed to load content details');
      const json = await res.json();
      setData(json);

      if (json.item) {
        const flags = {
          isAgeRestricted: !!json.item.isAgeRestricted,
          isCommentsDisabled: !!json.item.isCommentsDisabled,
          isSensitive: !!json.item.isSensitive,
        };
        setIsAgeRestricted(flags.isAgeRestricted);
        setIsCommentsDisabled(flags.isCommentsDisabled);
        setIsSensitive(flags.isSensitive);
        setSavedFlags(flags);
      }
    } catch (err: any) {
      setError(err.message || 'Error loading details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContentDetail();
  }, [type, id, userRole]);

  const handleStatusChange = async (action: string, newStatus: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/content/${type}/${id}/status`, {
        method: 'PATCH',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-role': userRole,
          'x-admin-id': 'current-admin',
        },
        body: JSON.stringify({
          action,
          newStatus,
          reason: selectedReason,
          removalType: selectedRemovalType,
          note,
          isAgeRestricted,
          isCommentsDisabled,
          isSensitive,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Action failed');

      showToast({ title: json.message || 'Content status updated', type: 'success' });
      fetchContentDetail();
      onRefresh();
    } catch (err: any) {
      showToast({ title: err.message || 'Failed to update content status', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const settingsDirty =
    isAgeRestricted !== savedFlags.isAgeRestricted ||
    isCommentsDisabled !== savedFlags.isCommentsDisabled ||
    isSensitive !== savedFlags.isSensitive;

  const handleSaveSettings = async () => {
    setSettingsSaving(true);
    try {
      const res = await fetch(`/api/admin/content/${type}/${id}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'UPDATE_SETTINGS', isAgeRestricted, isCommentsDisabled, isSensitive }),
      });
      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to save video settings');

      showToast({ title: json.message || 'Video settings saved', type: 'success' });
      fetchContentDetail();
      onRefresh();
    } catch (err: any) {
      showToast({ title: err.message || 'Failed to save video settings', type: 'error' });
    } finally {
      setSettingsSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-8 text-white">
          Loading content details...
        </div>
      </div>
    );
  }

  const item = data?.item || data?.content;

  if (error || !item) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-6 text-white">
          <p className="text-red-400">{error || 'Content not found'}</p>
          <button onClick={onClose} className="mt-4 rounded-lg bg-gray-800 px-4 py-2 text-white">
            Close
          </button>
        </div>
      </div>
    );
  }

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'HIDDEN':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'RESTRICTED':
        return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      case 'REMOVED_BY_ADMIN':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };

  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div className="w-full max-w-2xl overflow-y-auto border-l border-gray-800 bg-[#111111] p-6 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-4">
          <div>
            <div className="flex items-center gap-2">
              <span className="font-mono text-xs uppercase text-emerald-400 font-semibold">{type} ITEM #{id}</span>
              <span className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadge(item.moderationStatus)}`}>
                {item.moderationStatus}
              </span>
            </div>
            <h2 className="font-semibold text-lg text-white mt-1">
              {item.title || item.name || 'Content Detail'}
            </h2>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-gray-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Content Body & Safe Preview */}
        <div className="mt-6 space-y-6">
          <div className="rounded-xl border border-gray-800 bg-[#161616] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <span className="text-gray-400 text-xs font-semibold uppercase">Content Payload / Preview</span>
              {/* Safe Preview Toggle (CNT-009) */}
              <button
                onClick={() => setRevealMedia(!revealMedia)}
                className="flex items-center gap-1.5 rounded bg-gray-800 px-2.5 py-1 text-xs text-gray-300 hover:bg-gray-700"
              >
                {revealMedia ? <EyeOff className="h-3.5 w-3.5" /> : <Eye className="h-3.5 w-3.5" />}
                {revealMedia ? 'Hide Sensitive Preview' : 'Click to Reveal Safe Preview'}
              </button>
            </div>

            {revealMedia ? (
              <div className="rounded-lg border border-gray-800 bg-[#0d0d0d] p-3 text-sm text-gray-200 space-y-2">
                <p>{item.content || item.description || item.about || 'No text content available.'}</p>

                {item.originalFile && (
                  <div className="mt-2 rounded bg-black/60 p-2 text-xs font-mono text-emerald-400">
                    Media File Path: {item.originalFile}
                  </div>
                )}
              </div>
            ) : (
              <div className="flex flex-col items-center justify-center rounded-lg border border-dashed border-gray-800 bg-[#0d0d0d] p-6 text-center text-gray-500 text-xs">
                <EyeOff className="h-6 w-6 mb-2 text-gray-600" />
                <p>Safe Preview Hidden by Default (CNT-009)</p>
                <p className="text-[11px] text-gray-600 mt-0.5">Click the reveal button above to inspect media/text.</p>
              </div>
            )}
          </div>

          {/* Author & Publication Info */}
          <div className="grid grid-cols-2 gap-4">
            <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
              <p className="text-gray-400 text-xs uppercase font-semibold">Author / Uploader</p>
              <p className="mt-1 font-medium text-white">{item.user?.username || item.uploader?.username || item.owner?.username || 'Unknown'}</p>
              <p className="text-gray-500 text-xs">{item.user?.email || item.uploader?.email || item.owner?.email || ''}</p>
            </div>

            <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
              <p className="text-gray-400 text-xs uppercase font-semibold">Creation Date</p>
              <p className="mt-1 font-medium text-white">{new Date(item.createdAt).toLocaleString()}</p>
              <p className="text-gray-500 text-xs">Removal Type: {item.removalType || 'N/A'}</p>
            </div>
          </div>

          {/* Moderation Snapshot (CNT-004) */}
          {item.moderationSnapshot && (
            <div className="rounded-lg border border-yellow-500/30 bg-yellow-500/10 p-4 text-xs space-y-1">
              <p className="font-semibold text-yellow-300">Immutable Moderation Snapshot Preserved (CNT-004)</p>
              <pre className="text-[11px] font-mono text-yellow-200 whitespace-pre-wrap overflow-x-auto p-2 bg-black/40 rounded">
                {item.moderationSnapshot}
              </pre>
            </div>
          )}

          {/* Video Specific Controls (CNT-005) */}
          {type.toUpperCase() === 'VIDEO' && isModerator && (
            <div className="rounded-xl border border-gray-800 bg-[#161616] p-4 space-y-3">
              <h3 className="font-semibold text-white text-sm">Video Specific Settings (CNT-005)</h3>
              <div className="space-y-2 text-xs">
                <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    checked={isAgeRestricted}
                    onChange={(e) => setIsAgeRestricted(e.target.checked)}
                    className="rounded border-gray-700 bg-gray-900 text-emerald-500"
                  />
                  Age Restricted (18+)
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    checked={isCommentsDisabled}
                    onChange={(e) => setIsCommentsDisabled(e.target.checked)}
                    className="rounded border-gray-700 bg-gray-900 text-emerald-500"
                  />
                  Disable Comments for Video
                </label>

                <label className="flex items-center gap-2 cursor-pointer text-gray-300">
                  <input
                    type="checkbox"
                    checked={isSensitive}
                    onChange={(e) => setIsSensitive(e.target.checked)}
                    className="rounded border-gray-700 bg-gray-900 text-emerald-500"
                  />
                  Mark as Sensitive Content
                </label>
              </div>

              <div className="flex items-center justify-end gap-3 border-t border-gray-800 pt-3">
                {settingsDirty && <span className="text-xs text-yellow-400">Unsaved changes</span>}
                <button
                  disabled={!settingsDirty || settingsSaving}
                  onClick={handleSaveSettings}
                  className="rounded-lg bg-emerald-600 px-4 py-2 text-xs font-medium text-white hover:bg-emerald-500 disabled:cursor-not-allowed disabled:opacity-40"
                >
                  {settingsSaving ? 'Saving...' : 'Save Video Settings'}
                </button>
              </div>
            </div>
          )}

          {/* Moderation Controls Panel */}
          {isModerator && (
            <div className="rounded-xl border border-gray-800 bg-[#161616] p-5 space-y-4">
              <h3 className="font-semibold text-white text-base">Content Moderation Actions</h3>

              {/* Policy Reason (CNT-004) */}
              <div>
                <label className="block text-gray-400 text-xs mb-1 font-medium">
                  Standardized Policy Reason (Required)
                </label>
                <select
                  value={selectedReason}
                  onChange={(e) => setSelectedReason(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-emerald-500"
                >
                  {CONTENT_MODERATION_REASONS.map((r) => (
                    <option key={r.id} value={r.id}>
                      {r.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Removal Type (CNT-006) */}
              <div>
                <label className="block text-gray-400 text-xs mb-1 font-medium">
                  Removal Type / Action Source (CNT-006)
                </label>
                <select
                  value={selectedRemovalType}
                  onChange={(e) => setSelectedRemovalType(e.target.value)}
                  className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-emerald-500"
                >
                  {REMOVAL_TYPES.map((t) => (
                    <option key={t.id} value={t.id}>
                      {t.label}
                    </option>
                  ))}
                </select>
              </div>

              {/* Action Buttons */}
              <div className="grid grid-cols-2 gap-3 pt-2">
                {item.moderationStatus !== 'HIDDEN' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleStatusChange('HIDE', 'HIDDEN')}
                    className="flex items-center justify-center gap-2 rounded-lg bg-yellow-600/30 text-yellow-300 border border-yellow-600/50 px-4 py-2.5 text-sm font-medium hover:bg-yellow-600/40"
                  >
                    <EyeOff className="h-4 w-4" /> Hide Content
                  </button>
                )}

                {item.moderationStatus !== 'RESTRICTED' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleStatusChange('RESTRICT', 'RESTRICTED')}
                    className="flex items-center justify-center gap-2 rounded-lg bg-orange-600/30 text-orange-300 border border-orange-600/50 px-4 py-2.5 text-sm font-medium hover:bg-orange-600/40"
                  >
                    <Shield className="h-4 w-4" /> Restrict Content
                  </button>
                )}

                {item.moderationStatus !== 'REMOVED_BY_ADMIN' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleStatusChange('REMOVE', 'REMOVED_BY_ADMIN')}
                    className="flex items-center justify-center gap-2 rounded-lg bg-red-600/30 text-red-300 border border-red-600/50 px-4 py-2.5 text-sm font-medium hover:bg-red-600/40"
                  >
                    <Trash2 className="h-4 w-4" /> Remove Content
                  </button>
                )}

                {item.moderationStatus !== 'ACTIVE' && (
                  <button
                    disabled={actionLoading}
                    onClick={() => handleStatusChange('RESTORE', 'ACTIVE')}
                    className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600/30 text-emerald-300 border border-emerald-600/50 px-4 py-2.5 text-sm font-medium hover:bg-emerald-600/40"
                  >
                    <CheckCircle className="h-4 w-4" /> Restore Content
                  </button>
                )}
              </div>
            </div>
          )}

          {/* Audit Trail Section */}
          <div className="space-y-3">
            <h3 className="font-semibold text-white text-sm flex items-center gap-2">
              <History className="h-4 w-4 text-emerald-400" /> Moderation Action History
            </h3>
            {data.auditLogs?.length === 0 ? (
              <p className="text-gray-500 text-xs py-2">No prior moderation actions logged for this item.</p>
            ) : (
              <div className="space-y-2">
                {data.auditLogs?.map((log: any) => (
                  <div key={log.id} className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs space-y-1">
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-emerald-400">{log.action}</span>
                      <span className="text-gray-500">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-gray-300">Reason: {log.reason}</p>
                    <p className="text-gray-500 text-[11px] font-mono">By Admin: {log.adminId}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
