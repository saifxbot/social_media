import { useState, useEffect } from 'react';
import {
  X,
  Shield,
  Ban,
  Clock,
  CheckCircle,
  AlertTriangle,
  FileText,
  Video,
  MessageSquare,
  Key,
  History,
  Trash2,
} from 'lucide-react';
import { USER_MODERATION_REASONS } from '@/constants/reasons';
import { useToast } from '@/hooks/useToast';

interface UserDetailProps {
  userId: string;
  userRole: string; // Admin role viewing
  onClose: () => void;
  onRefresh: () => void;
}

export function UserDetail({ userId, userRole, onClose, onRefresh }: UserDetailProps) {
  const [user, setUser] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [actionLoading, setActionLoading] = useState(false);

  // Modal form states
  const [activeTab, setActiveTab] = useState<'overview' | 'sessions' | 'history'>('overview');
  const [selectedReason, setSelectedReason] = useState<string>(USER_MODERATION_REASONS[0].id);
  const [customNote, setCustomNote] = useState('');
  const [suspendDays, setSuspendDays] = useState('7');
  const { showToast } = useToast();

  const isSuperAdmin = userRole.toLowerCase() === 'super_admin' || userRole.toLowerCase() === 'admin';
  const isModerator = isSuperAdmin || userRole.toLowerCase() === 'moderator';
  const isSupportAgent = isModerator || userRole.toLowerCase() === 'support_agent';
  const isAnalyst = userRole.toLowerCase() === 'analyst';

  const fetchUserDetails = async () => {
    setLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}`, {
        headers: { 'x-admin-role': userRole },
      });
      const data = await res.json();
      if (!res.ok) throw new Error(data.error || data.message || 'Failed to load user details');
      setUser(data.user);
    } catch (err: any) {
      setError(err.message || 'Error loading details');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUserDetails();
  }, [userId, userRole]);

  const handleStatusChange = async (action: string, newStatus: string) => {
    setActionLoading(true);
    try {
      let suspendedUntil: string | undefined = undefined;
      if (newStatus === 'SUSPENDED') {
        const days = parseInt(suspendDays, 10) || 7;
        suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000).toISOString();
      }

      const res = await fetch(`/api/admin/users/${userId}/status`, {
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
          note: customNote,
          suspendedUntil,
        }),
      });

      const json = await res.json();
      if (!res.ok) {
        throw new Error(json.error || 'Action failed');
      }

      showToast({ title: json.message || 'User status updated', type: 'success' });
      fetchUserDetails();
      onRefresh();
    } catch (err: any) {
      showToast({ title: err.message || 'Failed to update user status', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  const handleRevokeSessions = async (sessionId?: string) => {
    setActionLoading(true);
    try {
      const res = await fetch(`/api/admin/users/${userId}/sessions/revoke`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-role': userRole,
          'x-admin-id': 'current-admin',
        },
        body: JSON.stringify({
          sessionId,
          revokeAll: !sessionId,
          reason: 'Manual session revocation by staff',
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Failed to revoke sessions');

      showToast({ title: json.message || 'Session(s) revoked successfully', type: 'success' });
      fetchUserDetails();
    } catch (err: any) {
      showToast({ title: err.message || 'Failed to revoke sessions', type: 'error' });
    } finally {
      setActionLoading(false);
    }
  };

  if (loading) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-8 text-white">
          Loading user details...
        </div>
      </div>
    );
  }

  if (error || !user) {
    return (
      <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-6 text-white">
          <p className="text-red-400">{error || 'User not found'}</p>
          <button onClick={onClose} className="mt-4 rounded-lg bg-gray-800 px-4 py-2 text-white">
            Close
          </button>
        </div>
      </div>
    );
  }

  const getBadgeColor = (status: string) => {
    switch (status) {
      case 'ACTIVE':
        return 'bg-green-500/20 text-green-400 border-green-500/30';
      case 'RESTRICTED':
        return 'bg-yellow-500/20 text-yellow-400 border-yellow-500/30';
      case 'SUSPENDED':
        return 'bg-orange-500/20 text-orange-400 border-orange-500/30';
      case 'BANNED':
        return 'bg-red-500/20 text-red-400 border-red-500/30';
      case 'PENDING_DELETION':
        return 'bg-purple-500/20 text-purple-400 border-purple-500/30';
      default:
        return 'bg-gray-500/20 text-gray-400 border-gray-500/30';
    }
  };


  // A restriction is stored in restrictedUntil (the status stays ACTIVE/WARNED), so show it
  // as RESTRICTED while it lasts; that also swaps the Restrict button for Restore.
  const isRestricted =
    Boolean(user.restrictedUntil && new Date(user.restrictedUntil) > new Date()) &&
    (user.moderationStatus === 'ACTIVE' || user.moderationStatus === 'WARNED');
  const displayStatus = isRestricted ? 'RESTRICTED' : user.moderationStatus;
  return (
    <div className="fixed inset-0 z-50 flex justify-end bg-black/70">
      <div className="w-full max-w-2xl overflow-y-auto border-l border-gray-800 bg-[#111111] p-6 text-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-gray-800 pb-4">
          <div className="flex items-center gap-3">
            <div className="flex h-12 w-12 items-center justify-center rounded-full bg-gradient-to-tr from-emerald-600 to-teal-500 font-bold text-white text-lg">
              {user.username?.[0]?.toUpperCase() || 'U'}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-semibold text-xl text-white">{user.username || 'Anonymous'}</h2>
                <span
                  className={`rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getBadgeColor(
                    displayStatus,
                  )}`}
                >
                  {displayStatus}
                </span>
              </div>
              <p className="text-gray-400 text-xs font-mono">{user.id}</p>
            </div>
          </div>
          <button onClick={onClose} className="rounded-lg p-2 text-gray-400 hover:bg-gray-800">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* View Tabs */}
        <div className="mt-4 flex border-b border-gray-800 text-sm">
          <button
            onClick={() => setActiveTab('overview')}
            className={`border-b-2 px-4 py-2 font-medium ${
              activeTab === 'overview'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            Overview & Actions
          </button>
          <button
            onClick={() => setActiveTab('sessions')}
            className={`border-b-2 px-4 py-2 font-medium ${
              activeTab === 'sessions'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            Active Sessions ({user.sessions?.length || 0})
          </button>
          <button
            onClick={() => setActiveTab('history')}
            className={`border-b-2 px-4 py-2 font-medium ${
              activeTab === 'history'
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-gray-400 hover:text-gray-200'
            }`}
          >
            Audit History ({user.auditLogs?.length || 0})
          </button>
        </div>

        {/* Tab 1: Overview */}
        {activeTab === 'overview' && (
          <div className="mt-6 space-y-6">
            {/* Account Info Cards */}
            <div className="grid grid-cols-2 gap-4">
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
                <p className="text-gray-400 text-xs uppercase font-semibold">Email Address</p>
                <p className="mt-1 font-medium text-white">{user.email || 'N/A'}</p>
                <span className="mt-1 inline-block text-[11px] text-gray-500">
                  Verified: {user.emailVerified ? 'Yes' : 'No'}
                </span>
              </div>
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
                <p className="text-gray-400 text-xs uppercase font-semibold">Phone Number</p>
                <p className="mt-1 font-medium text-white">{user.phoneNumber || 'N/A'}</p>
                <span className="mt-1 inline-block text-[11px] text-gray-500">
                  Joined: {new Date(user.createdAt).toLocaleDateString()}
                </span>
              </div>
            </div>

            {/* Content Stats Bar */}
            <div className="grid grid-cols-4 gap-3">
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-center">
                <FileText className="mx-auto h-5 w-5 text-blue-400" />
                <p className="mt-1 font-bold text-white text-lg">{user._count?.post || 0}</p>
                <p className="text-gray-400 text-xs">Posts</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-center">
                <Video className="mx-auto h-5 w-5 text-purple-400" />
                <p className="mt-1 font-bold text-white text-lg">{user._count?.videos || 0}</p>
                <p className="text-gray-400 text-xs">Videos</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-center">
                <MessageSquare className="mx-auto h-5 w-5 text-emerald-400" />
                <p className="mt-1 font-bold text-white text-lg">{user._count?.comments || 0}</p>
                <p className="text-gray-400 text-xs">Comments</p>
              </div>
              <div className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-center">
                <AlertTriangle className="mx-auto h-5 w-5 text-red-400" />
                <p className="mt-1 font-bold text-red-400 text-lg">{user._count?.userViolations || 0}</p>
                <p className="text-gray-400 text-xs">Violations</p>
              </div>
            </div>

            {/* Status Expiry Info */}
            {user.suspendedUntil && (
              <div className="flex items-center gap-3 rounded-lg border border-orange-500/30 bg-orange-500/10 p-4 text-orange-300 text-sm">
                <Clock className="h-5 w-5 flex-shrink-0" />
                <div>
                  <p className="font-semibold">Account Suspended</p>
                  <p className="text-xs">
                    Auto-expires on {new Date(user.suspendedUntil).toLocaleString()} back to Active.
                  </p>
                </div>
              </div>
            )}

            {/* Moderation Controls Panel */}
            {!isAnalyst && (
              <div className="rounded-xl border border-gray-800 bg-[#161616] p-5 space-y-4">
                <h3 className="font-semibold text-white text-base">Account State Management</h3>

                {/* Reason Dropdown (USR-004) */}
                <div>
                  <label className="block text-gray-400 text-xs mb-1 font-medium">
                    Standardized Moderation Reason (Required)
                  </label>
                  <select
                    value={selectedReason}
                    onChange={(e) => setSelectedReason(e.target.value)}
                    className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-emerald-500"
                  >
                    {USER_MODERATION_REASONS.map((r) => (
                      <option key={r.id} value={r.id}>
                        {r.label}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Optional Internal Note */}
                <div>
                  <label className="block text-gray-400 text-xs mb-1 font-medium">
                    Optional Internal Staff Note
                  </label>
                  <textarea
                    value={customNote}
                    onChange={(e) => setCustomNote(e.target.value)}
                    placeholder="Enter context, reference ticket, or internal notes..."
                    className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-emerald-500"
                    rows={2}
                  />
                </div>

                {/* Suspension Duration selector */}
                <div>
                  <label className="block text-gray-400 text-xs mb-1 font-medium">
                    Suspension Duration (If applying Suspension)
                  </label>
                  <select
                    value={suspendDays}
                    onChange={(e) => setSuspendDays(e.target.value)}
                    className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
                  >
                    <option value="1">1 Day</option>
                    <option value="3">3 Days</option>
                    <option value="7">7 Days (Default)</option>
                    <option value="14">14 Days</option>
                    <option value="30">30 Days</option>
                  </select>
                </div>

                {/* State Action Buttons */}
                <div className="grid grid-cols-2 gap-3 pt-2">
                  {isModerator && displayStatus !== 'RESTRICTED' && (
                    <button
                      disabled={actionLoading}
                      onClick={() => handleStatusChange('RESTRICT', 'RESTRICTED')}
                      className="flex items-center justify-center gap-2 rounded-lg bg-yellow-600/30 text-yellow-300 border border-yellow-600/50 px-4 py-2.5 text-sm font-medium hover:bg-yellow-600/40"
                    >
                      <Shield className="h-4 w-4" /> Restrict Account
                    </button>
                  )}

                  {isModerator && user.moderationStatus !== 'SUSPENDED' && (
                    <button
                      disabled={actionLoading}
                      onClick={() => handleStatusChange('SUSPEND', 'SUSPENDED')}
                      className="flex items-center justify-center gap-2 rounded-lg bg-orange-600/30 text-orange-300 border border-orange-600/50 px-4 py-2.5 text-sm font-medium hover:bg-orange-600/40"
                    >
                      <Clock className="h-4 w-4" /> Suspend Account
                    </button>
                  )}

                  {/* Super Admin ONLY Ban Button */}
                  {isSuperAdmin && user.moderationStatus !== 'BANNED' && (
                    <button
                      disabled={actionLoading}
                      onClick={() => handleStatusChange('BAN', 'BANNED')}
                      className="flex items-center justify-center gap-2 rounded-lg bg-red-600/30 text-red-300 border border-red-600/50 px-4 py-2.5 text-sm font-medium hover:bg-red-600/40"
                    >
                      <Ban className="h-4 w-4" /> Ban Account (Permanent)
                    </button>
                  )}

                  {/* Restore / Unban */}
                  {isModerator && displayStatus !== 'ACTIVE' && (
                    <button
                      disabled={actionLoading}
                      onClick={() => handleStatusChange('RESTORE', 'ACTIVE')}
                      className="flex items-center justify-center gap-2 rounded-lg bg-emerald-600/30 text-emerald-300 border border-emerald-600/50 px-4 py-2.5 text-sm font-medium hover:bg-emerald-600/40"
                    >
                      <CheckCircle className="h-4 w-4" /> Restore / Activate
                    </button>
                  )}
                </div>

                {!isSuperAdmin && (
                  <p className="text-gray-500 text-xs italic">
                    Note: Banning accounts permanently requires Super Admin privileges.
                  </p>
                )}
              </div>
            )}
          </div>
        )}

        {/* Tab 2: Active Sessions */}
        {activeTab === 'sessions' && (
          <div className="mt-6 space-y-4">
            <div className="flex items-center justify-between">
              <h3 className="font-semibold text-white text-sm">Active Session Revocation</h3>
              {isSupportAgent && user.sessions?.length > 0 && (
                <button
                  onClick={() => handleRevokeSessions()}
                  disabled={actionLoading}
                  className="rounded-lg bg-red-600/20 border border-red-500/30 text-red-400 px-3 py-1.5 text-xs font-semibold hover:bg-red-600/30"
                >
                  Revoke All Sessions
                </button>
              )}
            </div>

            {user.sessions?.length === 0 ? (
              <p className="text-gray-500 text-sm py-4 text-center">No active sessions found for user.</p>
            ) : (
              <div className="space-y-2">
                {user.sessions?.map((sess: any) => (
                  <div
                    key={sess.id}
                    className="flex items-center justify-between rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs"
                  >
                    <div className="flex items-center gap-3">
                      <Key className="h-4 w-4 text-emerald-400" />
                      <div>
                        <p className="font-mono text-gray-300">Token ID: {sess.id.slice(0, 16)}...</p>
                        <p className="text-gray-500">Expires: {new Date(sess.expires).toLocaleString()}</p>
                      </div>
                    </div>
                    {isSupportAgent && (
                      <button
                        onClick={() => handleRevokeSessions(sess.id)}
                        className="rounded bg-red-600/20 text-red-400 px-2.5 py-1 text-xs hover:bg-red-600/30"
                      >
                        Force Revoke
                      </button>
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Tab 3: Audit History */}
        {activeTab === 'history' && (
          <div className="mt-6 space-y-3">
            <h3 className="font-semibold text-white text-sm">Target Audit Log Trail</h3>
            {user.auditLogs?.length === 0 ? (
              <p className="text-gray-500 text-sm py-4 text-center">No prior audit logs recorded.</p>
            ) : (
              <div className="space-y-2">
                {user.auditLogs?.map((log: any) => (
                  <div
                    key={log.id}
                    className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs space-y-1"
                  >
                    <div className="flex items-center justify-between font-semibold">
                      <span className="text-emerald-400">{log.action}</span>
                      <span className="text-gray-500">{new Date(log.createdAt).toLocaleString()}</span>
                    </div>
                    <p className="text-gray-300">
                      Reason: <span className="text-white">{log.reason}</span>
                    </p>
                    {log.note && <p className="text-gray-400 italic">Note: {log.note}</p>}
                    <p className="text-gray-500 text-[11px] font-mono">Admin: {log.adminId}</p>
                  </div>
                ))}
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
}
