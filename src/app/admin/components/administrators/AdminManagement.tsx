import { useState, useEffect } from 'react';
import { UserCheck, Shield, Lock, Plus, RefreshCw, KeyRound, X } from 'lucide-react';
import { StaffRole } from '../layout/DashboardLayout';

interface AdminManagementProps {
  userRole: StaffRole;
}

export function AdminManagement({ userRole }: AdminManagementProps) {
  const [admins, setAdmins] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);
  const [statusMessage, setStatusMessage] = useState<string | null>(null);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form fields for new admin creation
  const [newUsername, setNewUsername] = useState('');
  const [newEmail, setNewEmail] = useState('');
  const [newName, setNewName] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [newRole, setNewRole] = useState('MODERATOR');
  const [submitting, setSubmitting] = useState(false);

  const fetchAdmins = async () => {
    setLoading(true);
    try {
      const res = await fetch('/api/admin/administrators');
      const json = await res.json();
      if (res.ok) {
        setAdmins(json.administrators || []);
      }
    } catch (err) {
      console.error('Failed to fetch administrators:', err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchAdmins();
  }, []);

  const handleCreateAdminSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitting(true);
    setStatusMessage(null);

    try {
      const res = await fetch('/api/admin/administrators', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          username: newUsername,
          email: newEmail,
          name: newName,
          password: newPassword,
          adminRole: newRole,
        }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Successfully created new administrator account for ${newEmail} as ${newRole}.`);
        setIsModalOpen(false);
        // Reset form
        setNewUsername('');
        setNewEmail('');
        setNewName('');
        setNewPassword('');
        setNewRole('MODERATOR');
        fetchAdmins();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleAdminAction = async (targetAdminId: string, action: 'DISABLE' | 'ENABLE' | 'CHANGE_ROLE', adminRole?: string) => {
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/administrators', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ targetAdminId, action, adminRole }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Successfully executed ${action} on staff account.`);
        fetchAdmins();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    }
  };

  const handleRevokeSessions = async (adminId: string) => {
    setStatusMessage(null);
    try {
      const res = await fetch('/api/admin/auth/sessions', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ adminId }),
      });

      const json = await res.json();
      if (res.ok) {
        setStatusMessage(`Revoked all active sessions for administrator.`);
        fetchAdmins();
      } else {
        setStatusMessage(`Error: ${json.error || json.message}`);
      }
    } catch (err: any) {
      setStatusMessage(`Failed: ${err.message}`);
    }
  };

  return (
    <div className="p-6 space-y-6">
      <div className="flex items-center justify-between border-b border-gray-800 pb-4">
        <div>
          <h2 className="text-xl font-bold text-white flex items-center gap-2">
            <UserCheck className="h-5 w-5 text-emerald-400" />
            Administrators & RBAC Management (Screen 11)
          </h2>
          <p className="text-xs text-gray-400">Super Administrator panel for managing staff identities, roles, MFA posture, and session revocation</p>
        </div>
        <div className="flex items-center gap-3">
          {userRole === 'super_admin' && (
            <button
              onClick={() => setIsModalOpen(true)}
              className="px-3.5 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white text-xs font-bold transition flex items-center gap-2 shadow-lg shadow-emerald-600/20"
            >
              <Plus className="h-4 w-4" />
              Create New Administrator
            </button>
          )}
          <button
            onClick={fetchAdmins}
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

      {/* Administrators Table */}
      <div className="rounded-xl border border-gray-800 bg-[#111111] overflow-hidden">
        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-[#161616] text-gray-400 font-semibold border-b border-gray-800">
              <tr>
                <th className="px-4 py-3">Administrator</th>
                <th className="px-4 py-3">Email</th>
                <th className="px-4 py-3">Assigned Role</th>
                <th className="px-4 py-3">MFA Posture</th>
                <th className="px-4 py-3">Active Sessions</th>
                <th className="px-4 py-3">Account Status</th>
                <th className="px-4 py-3 text-right">Super Admin Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-gray-800/60 text-gray-300">
              {admins.length > 0 ? (
                admins.map((adm) => (
                  <tr key={adm.id} className="hover:bg-[#161616]/60 transition">
                    <td className="px-4 py-3 font-medium text-white">
                      {adm.username || adm.name || adm.id}
                    </td>
                    <td className="px-4 py-3 text-gray-400 font-mono text-[11px]">{adm.email}</td>
                    <td className="px-4 py-3">
                      <select
                        value={adm.adminRole}
                        disabled={userRole !== 'super_admin'}
                        onChange={(e) => handleAdminAction(adm.id, 'CHANGE_ROLE', e.target.value)}
                        className="rounded border border-gray-700 bg-[#181818] px-2 py-1 text-xs font-semibold text-emerald-400 focus:outline-none"
                      >
                        <option value="SUPER_ADMIN">SUPER_ADMIN</option>
                        <option value="MODERATOR">MODERATOR</option>
                        <option value="SUPPORT_AGENT">SUPPORT_AGENT</option>
                        <option value="OPERATIONS_ADMIN">OPERATIONS_ADMIN</option>
                        <option value="ANALYST_AUDITOR">ANALYST_AUDITOR</option>
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <span className={`inline-flex items-center gap-1 px-2 py-0.5 rounded text-[10px] font-bold ${
                        adm.isMfaEnabled ? 'bg-emerald-950 text-emerald-400 border border-emerald-800' : 'bg-amber-950 text-amber-400 border border-amber-800'
                      }`}>
                        <Lock className="h-3 w-3" />
                        {adm.isMfaEnabled ? 'MFA Mandatory' : 'Pending MFA Setup'}
                      </span>
                    </td>
                    <td className="px-4 py-3 font-mono text-gray-300">{adm._count?.adminSessions ?? 0}</td>
                    <td className="px-4 py-3">
                      <span className={`inline-block px-2 py-0.5 rounded text-[10px] font-bold ${
                        adm.disabledAt ? 'bg-red-950 text-red-400 border border-red-800' : 'bg-emerald-950 text-emerald-400 border border-emerald-800'
                      }`}>
                        {adm.disabledAt ? 'DISABLED' : 'ACTIVE'}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right">
                      <div className="flex items-center justify-end gap-2">
                        <button
                          onClick={() => handleRevokeSessions(adm.id)}
                          className="px-2.5 py-1 bg-gray-800 hover:bg-gray-700 text-gray-300 rounded text-xs font-semibold"
                          title="Revoke active sessions"
                        >
                          Revoke Sessions
                        </button>
                        {userRole === 'super_admin' && (
                          adm.disabledAt ? (
                            <button
                              onClick={() => handleAdminAction(adm.id, 'ENABLE')}
                              className="px-2.5 py-1 bg-emerald-600 hover:bg-emerald-500 text-white rounded text-xs font-semibold"
                            >
                              Enable
                            </button>
                          ) : (
                            <button
                              onClick={() => handleAdminAction(adm.id, 'DISABLE')}
                              className="px-2.5 py-1 bg-red-800 hover:bg-red-700 text-white rounded text-xs font-semibold"
                            >
                              Disable Account
                            </button>
                          )
                        )}
                      </div>
                    </td>
                  </tr>
                ))
              ) : (
                <tr>
                  <td colSpan={7} className="px-4 py-8 text-center text-gray-500 text-xs">
                    No administrative accounts found.
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Create New Administrator Modal */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm">
          <div className="w-full max-w-md rounded-2xl border border-gray-800 bg-[#111111] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-gray-800 pb-3">
              <h3 className="text-base font-bold text-white flex items-center gap-2">
                <Shield className="h-5 w-5 text-emerald-400" />
                Create New Administrator
              </h3>
              <button
                onClick={() => setIsModalOpen(false)}
                className="text-gray-400 hover:text-white"
              >
                <X className="h-5 w-5" />
              </button>
            </div>

            <form onSubmit={handleCreateAdminSubmit} className="space-y-3 text-xs">
              <div>
                <label className="block text-gray-300 font-semibold mb-1">Full Name</label>
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="e.g. John Smith"
                  className="w-full rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Staff Email Address</label>
                <input
                  type="email"
                  required
                  value={newEmail}
                  onChange={(e) => setNewEmail(e.target.value)}
                  placeholder="e.g. moderator@platform.com"
                  className="w-full rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Username</label>
                <input
                  type="text"
                  required
                  value={newUsername}
                  onChange={(e) => setNewUsername(e.target.value)}
                  placeholder="e.g. moderator_john"
                  className="w-full rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Initial Staff Password</label>
                <input
                  type="password"
                  required
                  value={newPassword}
                  onChange={(e) => setNewPassword(e.target.value)}
                  placeholder="••••••••••••"
                  className="w-full rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-white focus:border-emerald-500 focus:outline-none"
                />
              </div>

              <div>
                <label className="block text-gray-300 font-semibold mb-1">Assigned Staff Role</label>
                <select
                  value={newRole}
                  onChange={(e) => setNewRole(e.target.value)}
                  className="w-full rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-emerald-400 font-semibold focus:border-emerald-500 focus:outline-none"
                >
                  <option value="MODERATOR">MODERATOR (Trust & Safety)</option>
                  <option value="SUPPORT_AGENT">SUPPORT_AGENT (Account Support)</option>
                  <option value="OPERATIONS_ADMIN">OPERATIONS_ADMIN (Media & Config)</option>
                  <option value="ANALYST_AUDITOR">ANALYST_AUDITOR (Read-only Audit)</option>
                  <option value="SUPER_ADMIN">SUPER_ADMIN (Full Platform)</option>
                </select>
              </div>

              <div className="pt-3 flex items-center justify-end gap-2 border-t border-gray-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-3.5 py-2 rounded-lg bg-gray-800 text-gray-300 font-semibold hover:bg-gray-700"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-2 rounded-lg bg-emerald-600 hover:bg-emerald-500 text-white font-bold transition shadow-lg shadow-emerald-600/20 disabled:opacity-50"
                >
                  {submitting ? 'Creating...' : 'Create Staff Account'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
