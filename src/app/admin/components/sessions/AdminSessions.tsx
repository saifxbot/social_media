import { useState, useEffect } from 'react';
import { KeyRound, RefreshCw, Trash2, ShieldAlert, CheckCircle2 } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

interface AdminSessionsProps {
  userRole: StaffRole;
}

export function AdminSessions({ userRole }: AdminSessionsProps) {
  const [sessions, setSessions] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);

  const fetchSessions = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/auth/sessions');
      const json = await res.json();
      if (res.ok) {
        setSessions(json.sessions || []);
      }
    } catch (err) {
      console.error('Failed to fetch sessions:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchSessions();
  }, []);

  const handleRevokeSession = async (sessionId: string) => {
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/auth/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ sessionId }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Successfully revoked session ID ${sessionId}`);
        fetchSessions();
      } else {
        setStatusMessage(`Failed: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed to revoke session: ${err.message}`);
    }
  };

  const handleRevokeAllSessions = async () => {
    if (!confirm('Are you sure you want to revoke ALL active sessions for this account?')) return;
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/auth/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ revokeAll: true }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage('Successfully revoked all active sessions.');
        fetchSessions();
      } else {
        setStatusMessage(`Failed: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed to revoke all sessions: ${err.message}`);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <KeyRound className="h-5 w-5 text-emerald-400" />
            Session Management & Revocation (AUTH-004)
          </h2>
          <p className="text-xs text-gray-400">View active login sessions, inspect IP/UserAgent device info, and revoke sessions on demand</p>
        </div>
        <div className="flex items-center gap-2">
          {userRole === 'super_admin' && (
            <button
              onClick={handleRevokeAllSessions}
              className="px-3 py-1.5 rounded-lg bg-red-950/60 border border-red-800/60 text-xs font-semibold text-red-300 hover:bg-red-900 transition flex items-center gap-1.5"
            >
              <Trash2 className="h-3.5 w-3.5" />
              Revoke All Active Sessions
            </button>
          )}
          <button
            onClick={fetchSessions}
            className="p-2 rounded-lg bg-[#161616] border border-gray-800 text-gray-300 hover:text-white"
          >
            <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
          </button>
        </div>
      </div>

      {statusMessage && (
        <div className="rounded-lg border border-emerald-500/30 bg-emerald-950/40 p-3 text-xs text-emerald-300 flex items-center justify-between">
          <span>{statusMessage}</span>
          <button onClick={() => setStatusMessage(null)} className="text-gray-400 hover:text-white">&times;</button>
        </div>
      )}

      {/* Sessions Table */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <table className="w-full text-left text-xs">
          <thead className="border-b border-gray-800 bg-[#161616] text-gray-400 uppercase font-mono text-[10px]">
            <tr>
              <th className="px-4 py-3">Session Token / ID</th>
              <th className="px-4 py-3">IP Address</th>
              <th className="px-4 py-3">User Agent / Device</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Expires At</th>
              <th className="px-4 py-3 text-right">Action</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-gray-800/60 text-gray-300">
            {loading ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">Loading active sessions...</td>
              </tr>
            ) : sessions.length === 0 ? (
              <tr>
                <td colSpan={6} className="px-4 py-8 text-center text-gray-500">No active login sessions found.</td>
              </tr>
            ) : (
              sessions.map((ses) => (
                <tr key={ses.id} className="hover:bg-[#161616]/50">
                  <td className="px-4 py-3 font-mono text-emerald-400 font-bold">{ses.id.slice(0, 16)}...</td>
                  <td className="px-4 py-3 font-mono text-gray-300">{ses.ipAddress || '127.0.0.1'}</td>
                  <td className="px-4 py-3 text-gray-400 max-w-xs truncate">{ses.userAgent || 'Mozilla/5.0 (Windows)'}</td>
                  <td className="px-4 py-3">
                    {ses.isRevoked ? (
                      <span className="inline-flex items-center gap-1 rounded bg-red-950/60 border border-red-800/60 px-2 py-0.5 text-[10px] font-mono text-red-400">
                        <ShieldAlert className="h-3 w-3" /> Revoked
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-950/60 border border-emerald-800/60 px-2 py-0.5 text-[10px] font-mono text-emerald-400">
                        <CheckCircle2 className="h-3 w-3" /> Active
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3 font-mono text-gray-400 text-[11px]">
                    {new Date(ses.expiresAt).toLocaleString()}
                  </td>
                  <td className="px-4 py-3 text-right">
                    {!ses.isRevoked && (
                      <button
                        onClick={() => handleRevokeSession(ses.id)}
                        className="px-2.5 py-1 rounded bg-red-900/40 hover:bg-red-800/60 border border-red-700/50 text-red-300 text-[11px] font-semibold transition"
                      >
                        Revoke
                      </button>
                    )}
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
