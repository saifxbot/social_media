import { useState, useEffect } from 'react';
import { Search, Filter, RefreshCw, Eye, ChevronLeft, ChevronRight, Shield, Trash2, CheckCircle, EyeOff } from 'lucide-react';
import { ContentDetail } from './ContentDetail';
import { CONTENT_MODERATION_REASONS } from '@/constants/reasons';
import { useToast } from '@/hooks/useToast';

interface ContentManagementProps {
  userRole?: string;
}

export function ContentManagement({ userRole = 'super_admin' }: ContentManagementProps) {
  const [contentType, setContentType] = useState('all');
  const [statusFilter, setStatusFilter] = useState('');
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);
  const [data, setData] = useState<any>(null);
  const [loading, setLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  // Selected item for drawer
  const [selectedItem, setSelectedItem] = useState<{ type: string; id: string } | null>(null);

  // Bulk actions state (CNT-008)
  const [selectedItems, setSelectedItems] = useState<{ type: string; id: string }[]>([]);
  const [bulkAction, setBulkAction] = useState('HIDE');
  const [bulkReason, setBulkReason] = useState(CONTENT_MODERATION_REASONS[0].id);
  const [showBulkConfirm, setShowBulkConfirm] = useState(false);
  const [bulkLoading, setBulkLoading] = useState(false);

  const { showToast } = useToast();
  const isSuperAdmin = userRole.toLowerCase() === 'super_admin' || userRole.toLowerCase() === 'admin';

  const fetchContent = async () => {
    setLoading(true);
    setLoadError(null);
    try {
      const params = new URLSearchParams({
        type: contentType,
        status: statusFilter,
        search: searchQuery,
        page: page.toString(),
        limit: '10',
      });
      const res = await fetch(`/api/admin/content?${params.toString()}`, {
        headers: { 'x-admin-role': userRole },
      });
      if (!res.ok) throw new Error('Failed to fetch content');
      const json = await res.json();
      setData(json);
    } catch (err) {
      console.error(err);
      // Clear the previous tab's rows so a failed load is never mistaken for this tab's data.
      setData(null);
      setLoadError('Failed to load content. Try Refresh.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchContent();
    setSelectedItems([]);
  }, [contentType, statusFilter, searchQuery, page, userRole]);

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

  const handleSelectItem = (type: string, id: string) => {
    const exists = selectedItems.some((item) => item.type === type && item.id === id);
    if (exists) {
      setSelectedItems(selectedItems.filter((item) => !(item.type === type && item.id === id)));
    } else {
      setSelectedItems([...selectedItems, { type, id }]);
    }
  };

  const handleBulkExecute = async () => {
    setBulkLoading(true);
    try {
      const res = await fetch('/api/admin/content/bulk-action', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'x-admin-role': userRole,
          'x-admin-id': 'current-admin',
        },
        body: JSON.stringify({
          items: selectedItems,
          action: bulkAction,
          reason: bulkReason,
          isPreview: false,
        }),
      });

      const json = await res.json();
      if (!res.ok) throw new Error(json.error || 'Bulk action failed');

      showToast({ title: json.message || 'Bulk action completed', type: 'success' });
      setSelectedItems([]);
      setShowBulkConfirm(false);
      fetchContent();
    } catch (err: any) {
      showToast({ title: err.message || 'Bulk action failed', type: 'error' });
    } finally {
      setBulkLoading(false);
    }
  };

  return (
    <div className="space-y-6 p-6">
      {/* Header */}
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-2xl font-bold text-white">Content Management</h1>
          <p className="text-sm text-gray-400">
            Cross-content search, policy enforcement, safe previews, and moderation workflow.
          </p>
        </div>
        <button
          onClick={fetchContent}
          className="flex items-center gap-2 rounded-lg border border-gray-800 bg-[#161616] px-3 py-2 text-xs font-medium text-gray-300 hover:bg-gray-800"
        >
          <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} /> Refresh
        </button>
      </div>

      {/* Content Type Tabs */}
      <div className="flex flex-wrap gap-2 border-b border-gray-800 pb-3">
        {[
          { id: 'all', label: 'All Content' },
          { id: 'post', label: 'Posts' },
          { id: 'video', label: 'Videos' },
          { id: 'comment', label: 'Comments' },
          { id: 'channel', label: 'Channels' },
        ].map((t) => (
          <button
            key={t.id}
            onClick={() => {
              setContentType(t.id);
              setPage(1);
            }}
            className={`rounded-lg px-4 py-2 text-xs font-medium transition-colors ${
              contentType === t.id
                ? 'bg-emerald-600 text-white'
                : 'bg-[#161616] text-gray-400 border border-gray-800 hover:text-gray-200'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Search & Status Filters */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
        <div className="relative md:col-span-2">
          <Search className="absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-gray-500" />
          <input
            value={searchQuery}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setPage(1);
            }}
            placeholder="Search titles, text, author names..."
            className="w-full rounded-lg border border-gray-800 bg-[#111111] py-2 pl-9 pr-4 text-sm text-white placeholder-gray-500 focus:border-emerald-500"
          />
        </div>

        <select
          value={statusFilter}
          onChange={(e) => {
            setStatusFilter(e.target.value);
            setPage(1);
          }}
          className="rounded-lg border border-gray-800 bg-[#111111] px-3 py-2 text-sm text-gray-300 focus:border-emerald-500"
        >
          <option value="">All Moderation Statuses</option>
          <option value="ACTIVE">Active</option>
          <option value="RESTRICTED">Restricted</option>
          <option value="HIDDEN">Hidden</option>
          <option value="REMOVED_BY_ADMIN">Removed by Admin</option>
        </select>
      </div>

      {/* Bulk Actions Bar (CNT-008 - Super Admin Only) */}
      {isSuperAdmin && selectedItems.length > 0 && (
        <div className="flex items-center justify-between rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-4 text-xs">
          <div className="flex items-center gap-3">
            <span className="font-semibold text-emerald-300">
              {selectedItems.length} Content Item(s) Selected for Bulk Action
            </span>
          </div>

          <button
            onClick={() => setShowBulkConfirm(true)}
            className="rounded-lg bg-emerald-600 px-4 py-2 font-medium text-white hover:bg-emerald-500"
          >
            Configure Bulk Action & Preview
          </button>
        </div>
      )}

      {/* Content Table */}
      <div className="overflow-x-auto rounded-xl border border-gray-800 bg-[#111111]">
        {/* Fixed layout: the title column absorbs leftover width and truncates, so long text
            (e.g. unbroken URLs) can't squeeze the other columns. Scrolls below min width. */}
        <table className="w-full min-w-[1000px] table-fixed text-left text-sm text-gray-300">
          <thead className="border-b border-gray-800 bg-[#161616] text-xs uppercase text-gray-400 font-semibold">
            <tr>
              {isSuperAdmin && (
                <th className="px-4 py-3 w-12">
                  <span className="sr-only">Select</span>
                </th>
              )}
              <th className="px-6 py-3">Type & Content Title</th>
              <th className="px-6 py-3 w-56">Author</th>
              <th className="px-6 py-3 w-48 whitespace-nowrap">Status</th>
              <th className="px-6 py-3 w-32 whitespace-nowrap">Created</th>
              <th className="px-6 py-3 w-32 text-right">Actions</th>
            </tr>
          </thead>

          <tbody className="divide-y divide-gray-800">
            {loading ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">
                  Loading content items...
                </td>
              </tr>
            ) : loadError ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-red-400">
                  {loadError}
                </td>
              </tr>
            ) : data?.items?.length === 0 ? (
              <tr>
                <td colSpan={6} className="py-8 text-center text-gray-500">
                  No content items found matching current filters.
                </td>
              </tr>
            ) : (
              data?.items?.map((item: any) => {
                const isSelected = selectedItems.some(
                  (s) => s.type === item.contentType && s.id === item.id.toString(),
                );
                return (
                  <tr key={`${item.contentType}-${item.id}`} className="hover:bg-[#161616] transition-colors">
                    {isSuperAdmin && (
                      <td className="px-4 py-4">
                        <input
                          type="checkbox"
                          checked={isSelected}
                          onChange={() => handleSelectItem(item.contentType, item.id.toString())}
                          className="rounded border-gray-700 bg-gray-900 text-emerald-500"
                        />
                      </td>
                    )}

                    <td className="px-6 py-4">
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="shrink-0 whitespace-nowrap rounded bg-gray-800 border border-gray-700 px-2 py-0.5 text-[10px] font-mono text-emerald-400 uppercase font-semibold">
                          {item.contentType}
                        </span>
                        <div className="min-w-0 flex-1">
                          <p dir="auto" className="truncate font-medium text-white" title={item.title || undefined}>
                            {item.title || 'Untitled Payload'}
                          </p>
                          {item.content && (
                            <p dir="auto" className="truncate text-xs text-gray-500 mt-0.5">
                              {item.content}
                            </p>
                          )}
                        </div>
                      </div>
                    </td>

                    <td className="px-6 py-4 text-xs">
                      <p className="truncate text-gray-200" title={item.author?.username}>
                        {item.author?.username || 'Unknown'}
                      </p>
                      <p className="truncate text-gray-500 text-[11px]" title={item.author?.email}>
                        {item.author?.email || ''}
                      </p>
                    </td>

                    <td className="px-6 py-4">
                      <span
                        className={`inline-block whitespace-nowrap rounded-full border px-2.5 py-0.5 text-xs font-semibold ${getStatusBadge(
                          item.moderationStatus,
                        )}`}
                      >
                        {item.moderationStatus}
                      </span>
                    </td>

                    <td className="px-6 py-4 text-xs text-gray-400 whitespace-nowrap">
                      {new Date(item.createdAt).toLocaleDateString()}
                    </td>

                    <td className="px-6 py-4 text-right">
                      <button
                        onClick={() => setSelectedItem({ type: item.contentType, id: item.id.toString() })}
                        className="inline-flex items-center gap-1.5 whitespace-nowrap rounded-lg border border-gray-700 bg-[#1e1e1e] px-3 py-1.5 text-xs font-medium text-blue-400 hover:bg-blue-600/20 hover:border-blue-500/50"
                      >
                        <Eye className="h-3.5 w-3.5" /> Inspect
                      </button>
                    </td>
                  </tr>
                );
              })
            )}
          </tbody>
        </table>
      </div>

      {/* Pagination Footer */}
      {data?.pagination && (
        <div className="flex items-center justify-between text-xs text-gray-400">
          <p>
            Page {data.pagination.page} of {data.pagination.totalPages} ({data.pagination.totalCount} items total)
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
              disabled={page >= data.pagination.totalPages}
              onClick={() => setPage(page + 1)}
              className="rounded-lg border border-gray-800 bg-[#161616] p-2 hover:bg-gray-800 disabled:opacity-40"
            >
              <ChevronRight className="h-4 w-4" />
            </button>
          </div>
        </div>
      )}

      {/* Content Detail Drawer */}
      {selectedItem && (
        <ContentDetail
          type={selectedItem.type}
          id={selectedItem.id}
          userRole={userRole}
          onClose={() => setSelectedItem(null)}
          onRefresh={fetchContent}
        />
      )}

      {/* Bulk Action Confirmation Modal (CNT-008) */}
      {showBulkConfirm && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4">
          <div className="w-full max-w-md rounded-xl border border-gray-800 bg-[#111111] p-6 text-white space-y-4">
            <h3 className="font-semibold text-lg text-white">Bulk Action Preview (CNT-008)</h3>
            <p className="text-xs text-gray-400">
              You are about to execute a bulk moderation action on {selectedItems.length} selected record(s).
            </p>

            <div>
              <label className="block text-gray-400 text-xs mb-1">Target Bulk Action</label>
              <select
                value={bulkAction}
                onChange={(e) => setBulkAction(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
              >
                <option value="HIDE">Hide Content</option>
                <option value="RESTRICT">Restrict Content</option>
                <option value="REMOVE">Remove Content (Admin)</option>
                <option value="RESTORE">Restore Content</option>
              </select>
            </div>

            <div>
              <label className="block text-gray-400 text-xs mb-1">Standardized Policy Reason</label>
              <select
                value={bulkReason}
                onChange={(e) => setBulkReason(e.target.value)}
                className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white"
              >
                {CONTENT_MODERATION_REASONS.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.label}
                  </option>
                ))}
              </select>
            </div>

            <div className="flex gap-3 pt-2">
              <button
                disabled={bulkLoading}
                onClick={handleBulkExecute}
                className="flex-1 rounded-lg bg-emerald-600 py-2.5 text-sm font-semibold text-white hover:bg-emerald-500"
              >
                {bulkLoading ? 'Executing...' : 'Confirm & Execute'}
              </button>
              <button
                onClick={() => setShowBulkConfirm(false)}
                className="rounded-lg bg-gray-800 px-4 py-2.5 text-sm text-gray-300 hover:bg-gray-700"
              >
                Cancel
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
