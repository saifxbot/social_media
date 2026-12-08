'use client';

import { useCallback, useEffect, useState } from 'react';

type PageStatus = 'PENDING' | 'APPROVED' | 'BLOCKED' | 'REJECTED';

interface BusinessPageItem {
  id: string;
  name: string;
  category: string;
  about: string | null;
  bio: string | null;
  logo: string | null;
  coverPhoto: string | null;
  address: string | null;
  location: string | null;
  phone: string | null;
  website: string | null;
  openHours: string | null;
  businessLicenseUrl: string | null;
  shareRegisterUrl: string | null;
  nationalIdUrl: string | null;
  nationalIdFullName: string | null;
  halalCertified: boolean;
  halalCertificateNo: string | null;
  ourValues: string[];
  status: PageStatus;
  rejectionReason: string | null;
  followersCount: number;
  viewsCount: number;
  createdAt: string;
  updatedAt: string;
  owner: {
    id: string;
    name: string | null;
    email: string | null;
    username: string | null;
    profilePhoto: string | null;
  };
}

interface PageCounts {
  pending: number;
  approved: number;
  blocked: number;
  rejected: number;
}

const TABS: { id: PageStatus; label: string }[] = [
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'BLOCKED', label: 'Blocked' },
  { id: 'REJECTED', label: 'Rejected' },
];

const STATUS_STYLES: Record<PageStatus, string> = {
  PENDING: 'bg-amber-950 text-amber-400 border border-amber-800/50',
  APPROVED: 'bg-emerald-950 text-emerald-400 border border-emerald-800/50',
  BLOCKED: 'bg-orange-950 text-orange-400 border border-orange-800/50',
  REJECTED: 'bg-red-950 text-red-400 border border-red-800/50',
};

export default function BusinessPagesReviewPage() {
  const [activeTab, setActiveTab] = useState<PageStatus>('PENDING');
  const [pages, setPages] = useState<BusinessPageItem[]>([]);
  const [counts, setCounts] = useState<PageCounts>({ pending: 0, approved: 0, blocked: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);
  const [actionId, setActionId] = useState<string | null>(null);
  const [reasonModal, setReasonModal] = useState<{
    pageId: string;
    action: 'reject' | 'block' | 'remove';
    title: string;
    confirmLabel: string;
  } | null>(null);
  const [reasonText, setReasonText] = useState('');

  const fetchPages = useCallback(async (status: PageStatus) => {
    setLoading(true);
    setError('');

    try {
      const response = await fetch(`/api/admin/business-pages?status=${status}`);
      const data = await response.json();

      if (response.ok) {
        setPages(data.pages ?? []);
        setCounts(data.counts ?? { pending: 0, approved: 0, blocked: 0, rejected: 0 });
      } else {
        setError(data.error?.message ?? 'Failed to fetch business pages');
      }
    } catch {
      setError('An error occurred while loading pages');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchPages(activeTab);
  }, [activeTab, fetchPages]);

  const refresh = () => fetchPages(activeTab);

  const runAction = async (pageId: string, fn: () => Promise<Response>) => {
    setActionId(pageId);
    setError('');
    setSuccess('');

    try {
      const response = await fn();
      const data = await response.json();

      if (response.ok) {
        setSuccess('Action completed successfully.');
        setReasonModal(null);
        setReasonText('');
        await refresh();
      } else {
        setError(data.error?.message ?? 'Action failed');
      }
    } catch {
      setError('Action failed');
    } finally {
      setActionId(null);
    }
  };

  const handleApprove = (pageId: string) =>
    runAction(pageId, () => fetch(`/api/admin/business-pages/${pageId}/approve`, { method: 'POST' }));

  const handleReject = (pageId: string) =>
    runAction(pageId, () =>
      fetch(`/api/admin/business-pages/${pageId}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reasonText }),
      }),
    );

  const handleBlock = (pageId: string) =>
    runAction(pageId, () =>
      fetch(`/api/admin/business-pages/${pageId}/block`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reasonText }),
      }),
    );

  const handleRemove = (pageId: string) =>
    runAction(pageId, () => fetch(`/api/admin/business-pages/${pageId}`, { method: 'DELETE' }));

  const openReasonModal = (
    pageId: string,
    action: 'reject' | 'block' | 'remove',
    title: string,
    confirmLabel: string,
  ) => {
    setReasonText('');
    setReasonModal({ pageId, action, title, confirmLabel });
  };

  const confirmReasonAction = () => {
    if (!reasonModal) return;
    if (reasonModal.action === 'reject') handleReject(reasonModal.pageId);
    if (reasonModal.action === 'block') handleBlock(reasonModal.pageId);
    if (reasonModal.action === 'remove') handleRemove(reasonModal.pageId);
  };

  const tabCount = (status: PageStatus) => {
    if (status === 'PENDING') return counts.pending;
    if (status === 'APPROVED') return counts.approved;
    if (status === 'BLOCKED') return counts.blocked;
    return counts.rejected;
  };

  return (
    <div className="space-y-6 p-6">
      <div className="border-b border-gray-800 pb-4">
        <h1 className="text-xl font-bold text-white">Business Pages</h1>
        <p className="mt-1 text-xs text-gray-400">
          Review new pages, manage live pages, and block or remove pages that violate guidelines.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-800">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setExpandedId(null);
              setReasonModal(null);
            }}
            className={`mb-[-1px] flex items-center gap-2 border-b-2 px-4 py-2 text-sm font-medium transition ${
              activeTab === tab.id
                ? 'border-emerald-500 text-emerald-400'
                : 'border-transparent text-gray-400 hover:text-white'
            }`}
          >
            {tab.label}
            <span
              className={`rounded-full px-2 py-0.5 text-xs ${
                activeTab === tab.id ? 'bg-emerald-950 text-emerald-400' : 'bg-[#1a1a1a] text-gray-400'
              }`}
            >
              {tabCount(tab.id)}
            </span>
          </button>
        ))}
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/50 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-lg border border-emerald-800/50 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      {loading ? (
        <div className="text-sm text-gray-400">Loading pages...</div>
      ) : pages.length === 0 ? (
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-12 text-center text-gray-500">
          No {activeTab.toLowerCase()} business pages.
        </div>
      ) : (
        <div className="space-y-4">
          {pages.map((page) => (
            <div key={page.id} className="rounded-xl border border-gray-800 bg-[#111111] p-5">
              <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-800">
                  {page.logo ? (
                    <img src={page.logo} alt={page.name} className="h-full w-full object-cover" />
                  ) : (
                    <span className="text-lg font-semibold text-gray-400">
                      {page.name.charAt(0).toUpperCase()}
                    </span>
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <h2 className="text-lg font-semibold text-white">{page.name}</h2>
                    <span className={`rounded-full px-2.5 py-0.5 text-xs font-medium ${STATUS_STYLES[page.status]}`}>
                      {page.status.toLowerCase()}
                    </span>
                    <span className="rounded bg-[#1a1a1a] px-2 py-0.5 text-xs text-gray-400">{page.category}</span>
                  </div>

                  <p className="mt-1 text-sm text-gray-400">
                    Owner: {page.owner.name ?? page.owner.username ?? page.owner.email}
                    {page.owner.email ? ` (${page.owner.email})` : ''}
                  </p>

                  <div className="mt-2 flex flex-wrap gap-4 text-xs text-gray-500">
                    <span>{page.followersCount.toLocaleString()} followers</span>
                    <span>{page.viewsCount.toLocaleString()} views</span>
                    <span>Updated {new Date(page.updatedAt).toLocaleString()}</span>
                  </div>

                  {(page.about || page.bio) && (
                    <p className="mt-2 line-clamp-2 text-sm text-gray-400">{page.about || page.bio}</p>
                  )}

                  {page.rejectionReason && (page.status === 'REJECTED' || page.status === 'BLOCKED') && (
                    <p className="mt-2 rounded-md bg-[#161616] px-3 py-2 text-sm text-gray-300">
                      <span className="font-medium">
                        {page.status === 'BLOCKED' ? 'Block reason: ' : 'Rejection reason: '}
                      </span>
                      {page.rejectionReason}
                    </p>
                  )}
                </div>

                <div className="flex shrink-0 flex-wrap gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expandedId === page.id ? null : page.id)}
                    className="rounded-md border border-gray-700 px-3 py-1.5 text-sm text-gray-300 hover:bg-[#1a1a1a]"
                  >
                    {expandedId === page.id ? 'Hide details' : 'Details'}
                  </button>

                  {(activeTab === 'PENDING' || activeTab === 'REJECTED' || activeTab === 'BLOCKED') && (
                    <button
                      type="button"
                      onClick={() => handleApprove(page.id)}
                      disabled={actionId === page.id}
                      className="rounded-md bg-green-600 px-3 py-1.5 text-sm font-medium text-white hover:bg-green-700 disabled:opacity-50"
                    >
                      {actionId === page.id ? 'Working...' : activeTab === 'PENDING' ? 'Approve' : 'Restore'}
                    </button>
                  )}

                  {activeTab === 'PENDING' && (
                    <>
                      <button
                        type="button"
                        onClick={() =>
                          openReasonModal(page.id, 'reject', 'Reject this page', 'Confirm reject')
                        }
                        disabled={actionId === page.id}
                        className="rounded-md border border-red-800/60 bg-red-900/20 px-3 py-1.5 text-sm text-red-400 hover:bg-red-900/40 disabled:opacity-50"
                      >
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          openReasonModal(
                            page.id,
                            'remove',
                            'Permanently remove this page',
                            'Confirm remove',
                          )
                        }
                        disabled={actionId === page.id}
                        className="rounded-md border border-red-800/60 bg-transparent px-3 py-1.5 text-sm text-red-400 hover:bg-red-900/20 disabled:opacity-50"
                      >
                        Remove
                      </button>
                    </>
                  )}

                  {activeTab === 'APPROVED' && (
                    <button
                      type="button"
                      onClick={() =>
                        openReasonModal(page.id, 'block', 'Block this page', 'Confirm block')
                      }
                      disabled={actionId === page.id}
                      className="rounded-md border border-orange-800/60 bg-orange-900/20 px-3 py-1.5 text-sm text-orange-400 hover:bg-orange-900/40 disabled:opacity-50"
                    >
                      Block
                    </button>
                  )}

                  {activeTab !== 'PENDING' && (
                    <button
                      type="button"
                      onClick={() =>
                        openReasonModal(
                          page.id,
                          'remove',
                          'Permanently remove this page',
                          'Confirm remove',
                        )
                      }
                      disabled={actionId === page.id}
                      className="rounded-md border border-red-800/60 bg-transparent px-3 py-1.5 text-sm text-red-400 hover:bg-red-900/20 disabled:opacity-50"
                    >
                      Remove
                    </button>
                  )}
                </div>
              </div>

              {expandedId === page.id && (
                <div className="mt-4 border-t border-gray-800 pt-4">
                  {page.coverPhoto && (
                    <img src={page.coverPhoto} alt="Cover" className="mb-4 h-40 w-full rounded-lg object-cover" />
                  )}
                  <div className="grid grid-cols-1 gap-3 text-sm sm:grid-cols-2">
                    {page.location && (
                      <div>
                        <span className="font-medium text-gray-300">Location: </span>
                        <span className="text-gray-400">{page.location}</span>
                      </div>
                    )}
                    {page.address && (
                      <div>
                        <span className="font-medium text-gray-300">Address: </span>
                        <span className="text-gray-400">{page.address}</span>
                      </div>
                    )}
                    {page.phone && (
                      <div>
                        <span className="font-medium text-gray-300">Phone: </span>
                        <span className="text-gray-400">{page.phone}</span>
                      </div>
                    )}
                    {page.website && (
                      <div>
                        <span className="font-medium text-gray-300">Website: </span>
                        <a href={page.website} target="_blank" rel="noopener noreferrer" className="text-sky-400 hover:underline">
                          {page.website}
                        </a>
                      </div>
                    )}
                    {page.halalCertified && (
                      <div>
                        <span className="font-medium text-gray-300">Halal: </span>
                        <span className="text-gray-400">
                          Certified{page.halalCertificateNo ? ` (#${page.halalCertificateNo})` : ''}
                        </span>
                      </div>
                    )}
                  </div>

                  <div className="mt-4 rounded-lg border border-gray-800 bg-[#161616] p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Verification documents
                    </p>
                    <div className="flex flex-col gap-2 text-sm">
                      <div>
                        <span className="font-medium text-gray-300">Name on ID: </span>
                        <span className="text-gray-400">
                          {page.nationalIdFullName ?? '—'}
                        </span>
                        {page.nationalIdFullName && page.owner.name && (
                          <span className="ml-2 text-xs text-gray-500">
                            (account: {page.owner.name})
                          </span>
                        )}
                      </div>
                      {page.nationalIdUrl ? (
                        <a
                          href={page.nationalIdUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline"
                        >
                          National ID / Passport
                        </a>
                      ) : (
                        <span className="text-gray-500">National ID / Passport — not provided</span>
                      )}
                      {page.businessLicenseUrl ? (
                        <a
                          href={page.businessLicenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline"
                        >
                          Business License
                        </a>
                      ) : (
                        <span className="text-gray-500">Business License — not provided (optional)</span>
                      )}
                      {page.shareRegisterUrl ? (
                        <a
                          href={page.shareRegisterUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-sky-400 hover:underline"
                        >
                          Share Register
                        </a>
                      ) : (
                        <span className="text-gray-500">Share Register — not provided (optional)</span>
                      )}
                    </div>
                  </div>

                  <p className="mt-3 text-xs text-gray-500">
                    Created {new Date(page.createdAt).toLocaleString()}
                  </p>
                </div>
              )}
            </div>
          ))}
        </div>
      )}

      {reasonModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
          <div className="w-full max-w-md rounded-lg border border-gray-800 bg-[#111111] p-6 shadow-xl">
            <h3 className="text-lg font-semibold text-white">{reasonModal.title}</h3>
            <p className="mt-2 text-sm text-gray-400">
              {reasonModal.action === 'remove'
                ? 'This permanently deletes the page and its business posts. This cannot be undone.'
                : 'Add an optional reason that will be stored and emailed to the page owner.'}
            </p>
            {reasonModal.action !== 'remove' && (
              <input
                type="text"
                value={reasonText}
                onChange={(e) => setReasonText(e.target.value)}
                placeholder="Reason (optional)"
                className="mt-4 w-full rounded-md border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-emerald-500 focus:outline-none"
              />
            )}
            <div className="mt-6 flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReasonModal(null)}
                className="rounded-md border border-gray-700 px-4 py-2 text-sm text-gray-300 hover:bg-[#1a1a1a]"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={confirmReasonAction}
                disabled={actionId === reasonModal.pageId}
                className={`rounded-md px-4 py-2 text-sm font-medium text-white disabled:opacity-50 ${
                  reasonModal.action === 'remove'
                    ? 'bg-red-600 hover:bg-red-700'
                    : reasonModal.action === 'block'
                      ? 'bg-orange-600 hover:bg-orange-700'
                      : 'bg-red-600 hover:bg-red-700'
                }`}
              >
                {actionId === reasonModal.pageId ? 'Working...' : reasonModal.confirmLabel}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
