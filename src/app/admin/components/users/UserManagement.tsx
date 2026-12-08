import { useState, useEffect } from 'react';
import { Search, Filter, Eye, ChevronLeft, ChevronRight, RefreshCw, Shield, AlertTriangle } from 'lucide-react';
import { UserDetail } from './UserDetail';

interface UserManagementProps {
  userRole?: string;
}

export function UserManagement({ userRole = 'super_admin' }: UserManagementProps) {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState('');
  const [selectedRoleFilter, setSelectedRoleFilter] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [selectedUserId, setSelectedUserId] = useState<string | null>(null);

  const fetchUsers = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams({
        search: searchQuery,
        status: selectedStatus,
        role: selectedRoleFilter,
        page: page.toString(),
        limit: '10',
      });
      const res = await fetch(`/api/admin/users?${params.toString()}`, {
        headers: { 'x-admin-role': userRole },
      });
      if (!res.ok) throw new Error('Failed to fetch users');
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchUsers();
  }, [searchQuery, selectedStatus, selectedRoleFilter, page, userRole]);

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

  return (
    <div className="space-y-6 p-6">
      {/* Header Banner */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">User Management</h1>
          <p className="text-sm text-gray-400">
            Search, inspect account state, revoke sessions, and moderate user accounts.
          </p>
        </div>
        <button
          onClick={fetchUsers}
          className="flex items-center gap-2 rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-800"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Search & Filters */}
      <div className="grid grid-cols-1 md:grid-cols-4 gap-3">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search by ID, username, email, or phone..."
            className="w-full rounded-lg border border-gray-800 bg-[#111111] py-2 pl-9 pr-4 text-sm text-white placeholder-gray-500 focus:border-emerald-500"
          />
        </div>

        <select
          value={selectedStatus}
          onChange={(e) => {
            setSelectedStatus(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-800 bg-[#111111] px-3 py-2 text-sm text-gray-300 focus:border-emerald-500"
        >
          <option value="">All Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="RESTRICTED">Restricted</option>
          <option value="SUSPENDED">Suspended</option>
          <option value="BANNED">Banned</option>
          <option value="PENDING_DELETION">Pending Deletion</option>
        </select>

        <select
          value={selectedRoleFilter}
          onChange={(e) => {
            setSelectedRoleFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-800 bg-[#111111] px-3 py-2 text-sm text-gray-300 focus:border-emerald-500"
        >
          <option value="">All Roles</option>
          <option value="USER">User</option>
          <option value="MODERATOR">Moderator</option>
          <option value="ADMIN">Admin</option>
        </select>
      </div>

      {/* Status Summary Pills */}
      {data?.stats && (
        <div className="flex flex-wrap gap-2 text-xs">
          {Object.entries(data.stats).map(([st, count]: any) => (
            <div
              key={st}
              onClick={() => setSelectedStatus(selectedStatus === st ? '' : st)}
              className={`cursor-pointer rounded-full border px-3 py-1 font-medium transition-colors ${getBadgeColor(
                st,
              )}`}
            >
              {st}: {count}
            </div>
          ))}
        </div>
      )}

      {/* Users Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-800 bg-[#111111]">
        <table className="w-full text-left text-sm text-gray-300">
          <thead className="border-b border-gray-800 bg-[#161616] text-xs uppercase text-gray-400 font-semibold">
            <tr>
              <th className="px-6 py-3">User & Contact</th>
              <th className="px-6 py-3">Role</th>
              <th className="px-6 py-3">Status</th>
              <th className="px-6 py-3">Content Counts</th>
              <th className="px-6 py-3 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-800">
            {loading ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-gray-500">
                  Loading user records...
                </td>
              </tr>
            ) : data?.users?.length === 0 ? (
              <tr>
                <td colSpan={5} className="py-8 text-center text-gray-500">
                  No users found matching query filters.
                </td>
              </tr>
            ) : (
              data?.users?.map((u: any) => (
                <tr key={u.id} className="hover:bg-[#161616] transition-colors">
                  <td className="px-6 py-4">
                    <div className="flex items-center gap-3">
                      <div className="flex h-9 w-9 items-center justify-center rounded-full bg-gray-800 font-bold text-white text-xs">
                        {u.username?.[0]?.toUpperCase() || 'U'}
                      </div>
                      <div>
                        <p className="font-semibold text-white">{u.username || u.name || 'Anonymous'}</p>
                        <p className="text-xs text-gray-400">{u.email || u.phoneNumber || u.id}</p>
                      </div>
                    </div>
                  </td>

                  <td className="px-6 py-4 font-mono text-xs text-gray-300">{u.role}</td>

                  <td className="px-6 py-4">
                    <span
                      className={`inline-block rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getBadgeColor(
                        u.moderationStatus,
                      )}`}
                    >
                      {u.moderationStatus}
                    </span>
                    {u.suspendedUntil && (
                      <p className="mt-1 text-[11px] text-orange-400">
                        Until {new Date(u.suspendedUntil).toLocaleDateString()}
                      </p>
                    )}
                  </td>

                  <td className="px-6 py-4 text-xs text-gray-400 space-x-3">
                    <span>Posts: {u._count?.post || 0}</span>
                    <span>Videos: {u._count?.videos || 0}</span>
                    <span>Comments: {u._count?.comments || 0}</span>
                  </td>

                  <td className="px-6 py-4 text-right">
                    <button
                      onClick={() => setSelectedUserId(u.id)}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-gray-700 bg-[#1e1e1e] px-3 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-600/20 hover:border-blue-500/50"
                    >
                      <Eye className="h-3.5 w-3.5" /> Inspect
                    </button>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {data?.pagination && (
        <div className="flex items-center justify-between text-xs text-gray-400">
          <p>
            Showing page {data.pagination.page} of {data.pagination.pages} ({data.pagination.total} total users)
          </p>
          <div className="flex items-center gap-2">
            <button
              disabled={page <= 1}
              onClick={() => setPage(page - 1)}
              className="rounded-lg border border-gray-800 bg-[#161616] p-2 hover:bg-gray-800 disabled:opacity-40"
            >
              <ChevronLeft className="h-4 w-4" />
            </button>
            <button
              disabled={page >= data.pagination.pages}
              onClick={() => setPage(page + 1)}
              className="rounded-lg border border-gray-800 bg-[#161616] p-2 hover:bg-gray-800 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Detail Drawer */}
      {selectedUserId && (
        <UserDetail
          userId={selectedUserId}
          userRole={userRole}
          onClose={() => setSelectedUserId(null)}
          onRefresh={fetchUsers}
        />
      )}
    </div>
  );
}
