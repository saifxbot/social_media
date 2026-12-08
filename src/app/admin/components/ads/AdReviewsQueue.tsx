'use client';

import { useCallback, useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { AdsAnalyticsPanel } from '@/app/admin/components/ads/AdsAnalyticsPanel';

type QueueTab = 'pending' | 'history' | 'analytics';
type HistoryFilter = 'HISTORY' | 'APPROVED' | 'REJECTED';

type AdReview = {
  id: string;
  entityType: 'CAMPAIGN' | 'AD_SET' | 'AD';
  entityId: string;
  campaignId: number;
  summary: string;
  status: 'PENDING' | 'APPROVED' | 'REJECTED' | string;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  campaign: {
    id: number;
    name: string;
    objective: string;
    status?: string;
    advertiser: { id: string; name: string | null; email: string | null };
    adSetCount?: number;
    adCount?: number;
  } | null;
};

type Targeting = {
  ageMin: number;
  ageMax: number;
  genders: string[];
  locations: string[];
  interests: string[];
} | null;

type DetailAd = {
  id: string;
  name: string;
  status: string;
  creativeType: string | null;
  headline: string | null;
  description: string | null;
  ctaText: string | null;
  ctaUrl: string | null;
  mediaUrl: string | null;
};

type DetailAdSet = {
  id: string;
  name: string;
  status: string;
  dailyBudget: number;
  currency: string;
  startDate: string | Date | null;
  endDate: string | Date | null;
  targeting: Targeting;
  ads: DetailAd[];
};

type ReviewDetail = {
  id: string;
  entityType: 'CAMPAIGN' | 'AD_SET' | 'AD';
  entityId: string;
  campaignId: number;
  summary: string;
  status: string;
  reason: string | null;
  submittedAt: string;
  reviewedAt: string | null;
  reviewedBy: string | null;
  campaignMissing: boolean;
  campaign: {
    id: number;
    name: string;
    objective: string;
    contentCategory: string;
    status: string;
    advertiser?: { id: string; name: string | null; email: string | null; username: string | null };
    adSets: DetailAdSet[];
  } | null;
};

const SENSITIVE_AD_CONTENT_CATEGORIES = [
  'FINANCIAL_SERVICES',
  'HEALTH_WELLNESS',
  'CHARITY_FUNDRAISING',
  'MATRIMONIAL_FAMILY',
  'EMPLOYMENT',
];
const PROHIBITED_AD_CONTENT_CATEGORIES = [
  'ALCOHOL',
  'GAMBLING',
  'INTEREST_BASED_FINANCE',
  'ADULT_CONTENT',
  'NON_HALAL_FOOD',
];

function contentCategoryLabel(category: string) {
  return category
    .toLowerCase()
    .split('_')
    .map((word) => word[0]?.toUpperCase() + word.slice(1))
    .join(' ');
}

function contentCategoryBadgeClass(category: string) {
  if (PROHIBITED_AD_CONTENT_CATEGORIES.includes(category)) return 'bg-red-950 text-red-400';
  if (SENSITIVE_AD_CONTENT_CATEGORIES.includes(category)) return 'bg-amber-950 text-amber-400';
  return 'bg-[#1a1a1a] text-gray-400';
}

type ReviewCounts = {
  pending: number;
  approved: number;
  rejected: number;
  history: number;
};

function reviewTypeLabel(entityType: AdReview['entityType']) {
  if (entityType === 'CAMPAIGN') return 'Campaign';
  if (entityType === 'AD_SET') return 'Ad set';
  return 'Ad';
}

function statusBadgeClass(status: string) {
  if (status === 'APPROVED') return 'bg-emerald-950 text-emerald-400';
  if (status === 'REJECTED') return 'bg-red-950 text-red-400';
  if (status === 'CHANGES_REQUESTED') return 'bg-sky-950 text-sky-400';
  return 'bg-amber-950 text-amber-400';
}

function formatMoney(amount: number, currency: string) {
  try {
    return new Intl.NumberFormat('en-US', { style: 'currency', currency }).format(amount);
  } catch {
    return `${currency} ${amount}`;
  }
}

function visibleAdSets(detail: ReviewDetail): DetailAdSet[] {
  const sets = detail.campaign?.adSets ?? [];
  if (detail.entityType === 'AD_SET') {
    return sets.filter((s) => s.id === detail.entityId);
  }
  if (detail.entityType === 'AD') {
    return sets
      .map((s) => ({ ...s, ads: s.ads.filter((a) => a.id === detail.entityId) }))
      .filter((s) => s.ads.length > 0);
  }
  return sets;
}

export default function AdReviewsQueue() {
  const [tab, setTabState] = useState<QueueTab>(() => {
    if (typeof window !== 'undefined') {
      const q = new URLSearchParams(window.location.search).get('tab');
      if (q === 'analytics' || q === 'history' || q === 'pending') return q;
    }
    return 'pending';
  });
  const setTab = useCallback((next: QueueTab) => {
    setTabState(next);
    if (typeof window === 'undefined') return;
    const url = new URL(window.location.href);
    if (next === 'pending') url.searchParams.delete('tab');
    else url.searchParams.set('tab', next);
    window.history.replaceState({}, '', url.pathname + url.search);
  }, []);
  const [historyFilter, setHistoryFilter] = useState<HistoryFilter>('HISTORY');
  const [reviews, setReviews] = useState<AdReview[]>([]);
  const [counts, setCounts] = useState<ReviewCounts>({
    pending: 0,
    approved: 0,
    rejected: 0,
    history: 0,
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [actionId, setActionId] = useState<string | null>(null);
  const [bulkBusy, setBulkBusy] = useState(false);
  const [modalOpen, setModalOpen] = useState(false);
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [detail, setDetail] = useState<ReviewDetail | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);

  const isPendingTab = tab === 'pending';
  const isHistoryTab = tab === 'history';
  const isAnalyticsTab = tab === 'analytics';

  const closeModal = useCallback(() => {
    setModalOpen(false);
    setSelectedId(null);
    setDetail(null);
    setDetailLoading(false);
  }, []);

  const fetchReviews = useCallback(async () => {
    setLoading(tab !== 'analytics');
    setError('');
    try {
      const status = tab === 'pending' ? 'PENDING' : tab === 'history' ? historyFilter : 'PENDING';
      const res = await fetch(`/api/admin/ads/reviews?status=${status}&limit=${tab === 'analytics' ? 1 : 100}`);
      const text = await res.text();
      let json: {
        reviews?: AdReview[];
        counts?: ReviewCounts;
        error?: { message?: string };
      } = {};
      try {
        json = text ? JSON.parse(text) : {};
      } catch {
        if (tab !== 'analytics') {
          setError(`Failed to load ad reviews (${res.status}). Restart the Next.js server and try again.`);
          setReviews([]);
        }
        return;
      }
      if (!res.ok) {
        if (tab !== 'analytics') {
          setError(json.error?.message ?? `Failed to load ad reviews (${res.status})`);
          setReviews([]);
        }
        return;
      }
      if (json.counts) setCounts(json.counts);
      if (tab !== 'analytics') {
        setReviews((json.reviews ?? []) as AdReview[]);
      }
    } catch {
      if (tab !== 'analytics') {
        setError('An error occurred while loading reviews');
        setReviews([]);
      }
    } finally {
      setLoading(false);
    }
  }, [historyFilter, tab]);

  useEffect(() => {
    void fetchReviews();
  }, [fetchReviews]);

  useEffect(() => {
    if (!modalOpen) return;
    const onKeyDown = (event: KeyboardEvent) => {
      if (event.key === 'Escape' && !actionId && !bulkBusy) closeModal();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [modalOpen, actionId, bulkBusy, closeModal]);

  const loadDetail = async (id: string) => {
    setSelectedId(id);
    setModalOpen(true);
    setDetail(null);
    setDetailLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/ads/reviews/${id}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message ?? 'Failed to load review detail');
        closeModal();
        return;
      }
      setDetail(json.review as ReviewDetail);
    } catch {
      setError('Failed to load review detail');
      closeModal();
    } finally {
      setDetailLoading(false);
    }
  };

  const runAction = async (id: string, fn: () => Promise<Response>) => {
    setActionId(id);
    setError('');
    setSuccess('');
    try {
      const res = await fn();
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error?.message ?? 'Action failed');
        return;
      }
      setSuccess(json.message || 'Action completed successfully.');
      closeModal();
      await fetchReviews();
    } catch {
      setError('Action failed');
    } finally {
      setActionId(null);
    }
  };

  const handleApprove = (id: string) =>
    runAction(id, () => fetch(`/api/admin/ads/reviews/${id}/approve`, { method: 'POST' }));

  const handleReject = (id: string) => {
    const reason = window.prompt('Rejection reason (optional)') ?? '';
    return runAction(id, () =>
      fetch(`/api/admin/ads/reviews/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: reason || null }),
      }),
    );
  };

  const handleRequestChanges = (id: string) => {
    const reason = window.prompt('What should the advertiser change?') ?? '';
    if (!reason.trim()) return;
    return runAction(id, () =>
      fetch(`/api/admin/ads/reviews/${id}/request-changes`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }),
    );
  };

  const handleBulk = async (action: 'approve' | 'reject' | 'clear') => {
    if (reviews.length === 0 || !isPendingTab) return;

    const labels = {
      approve: 'Approve all pending reviews?',
      reject: 'Reject all pending reviews?',
      clear: 'Clear all pending reviews from the queue? (does not change ad delivery status)',
    };
    if (!window.confirm(labels[action])) return;

    let reason: string | null = null;
    if (action === 'reject' || action === 'clear') {
      reason =
        window.prompt(action === 'clear' ? 'Clear reason (optional)' : 'Rejection reason (optional)') ?? '';
    }

    setBulkBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/admin/ads/reviews/bulk', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, reason: reason || null }),
      });
      const json = await res.json().catch(() => ({}));
      if (!res.ok) {
        setError(json.error?.message ?? 'Bulk action failed');
        return;
      }
      setSuccess(
        action === 'clear'
          ? `Cleared ${json.processed ?? 0} review(s) from the queue.`
          : `Processed ${json.processed ?? 0} review(s)${json.failed ? `, ${json.failed} failed` : ''}.`,
      );
      closeModal();
      await fetchReviews();
    } catch {
      setError('Bulk action failed');
    } finally {
      setBulkBusy(false);
    }
  };

  return (
    <div>
      {error && (
        <div className="mb-4 rounded-lg border border-red-800/50 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="mb-4 rounded-lg border border-emerald-800/50 bg-emerald-950/40 px-4 py-3 text-sm text-emerald-300">
          {success}
        </div>
      )}

      <div className="mb-4 flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-lg border border-gray-800 bg-[#111111] p-1">
          <button
            type="button"
            onClick={() => {
              setTab('pending');
              closeModal();
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${
              tab === 'pending' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
            }`}>
            Pending
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                tab === 'pending' ? 'bg-white/20 text-white' : 'bg-[#1a1a1a] text-gray-400'
              }`}>
              {counts.pending}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('history');
              closeModal();
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${
              tab === 'history' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
            }`}>
            History
            <span
              className={`ml-1.5 rounded-full px-1.5 py-0.5 text-[10px] ${
                tab === 'history' ? 'bg-white/20 text-white' : 'bg-[#1a1a1a] text-gray-400'
              }`}>
              {counts.history}
            </span>
          </button>
          <button
            type="button"
            onClick={() => {
              setTab('analytics');
              closeModal();
            }}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold transition ${
              tab === 'analytics' ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
            }`}>
            Ad Analytics
          </button>
        </div>

        {isHistoryTab && (
          <select
            value={historyFilter}
            onChange={(e) => setHistoryFilter(e.target.value as HistoryFilter)}
            className="rounded-md border border-gray-700 bg-[#111111] px-3 py-1.5 text-sm text-gray-300">
            <option value="HISTORY">All past decisions</option>
            <option value="APPROVED">Approved only ({counts.approved})</option>
            <option value="REJECTED">Rejected only ({counts.rejected})</option>
          </select>
        )}
      </div>

      {isAnalyticsTab ? (
        <AdsAnalyticsPanel enabled={isAnalyticsTab} />
      ) : (
        <>
          {isPendingTab && reviews.length > 0 && (
            <div className="mb-4 flex flex-wrap items-center gap-2">
              <button
                type="button"
                disabled={bulkBusy || loading}
                onClick={() => handleBulk('approve')}
                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                Accept all
              </button>
              <button
                type="button"
                disabled={bulkBusy || loading}
                onClick={() => handleBulk('reject')}
                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50">
                Reject all
              </button>
              <button
                type="button"
                disabled={bulkBusy || loading}
                onClick={() => handleBulk('clear')}
                className="rounded-md border border-gray-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-[#1a1a1a] disabled:opacity-50">
                Clear all
              </button>
              {bulkBusy && <span className="text-xs text-gray-500">Working…</span>}
            </div>
          )}

          {loading ? (
            <p className="text-sm text-gray-400">Loading ad reviews…</p>
          ) : reviews.length === 0 ? (
            <div className="rounded-xl border border-dashed border-gray-800 bg-[#111111] p-10 text-center text-sm text-gray-500">
              {isPendingTab
                ? 'No pending campaign, ad set, or ad reviews.'
                : historyFilter === 'APPROVED'
                  ? 'No approved campaigns, ad sets, or ads yet.'
                  : historyFilter === 'REJECTED'
                    ? 'No rejected campaigns, ad sets, or ads yet.'
                    : 'No past approval or rejection history yet.'}
            </div>
          ) : (
            <div className="overflow-hidden rounded-xl border border-gray-800 bg-[#111111]">
              <table className="w-full text-left text-sm">
                <thead className="bg-[#161616] text-xs uppercase tracking-wide text-gray-400">
                  <tr>
                    <th className="px-4 py-3">Type</th>
                    <th className="px-4 py-3">Summary</th>
                    <th className="px-4 py-3">Campaign</th>
                    <th className="px-4 py-3">Advertiser</th>
                    {!isPendingTab && <th className="px-4 py-3">Decision</th>}
                    <th className="px-4 py-3">{isPendingTab ? 'Submitted' : 'Reviewed'}</th>
                    <th className="px-4 py-3 text-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {reviews.map((review) => {
                    const missing = !review.campaign;
                    return (
                      <tr
                        key={review.id}
                        onClick={() => loadDetail(review.id)}
                        className="cursor-pointer border-t border-gray-800 hover:bg-[#161616]/60">
                        <td className="px-4 py-3 font-medium text-white">
                          {reviewTypeLabel(review.entityType)}
                          {missing && (
                            <span className="ml-2 rounded bg-amber-950 px-1.5 py-0.5 text-[10px] font-semibold uppercase text-amber-400">
                              Missing
                            </span>
                          )}
                          {review.entityType === 'CAMPAIGN' && review.campaign && (
                            <p className="mt-0.5 text-[11px] font-normal text-gray-500">
                              {review.campaign.adSetCount ?? 0} ad set
                              {(review.campaign.adSetCount ?? 0) === 1 ? '' : 's'} ·{' '}
                              {review.campaign.adCount ?? 0} ad
                              {(review.campaign.adCount ?? 0) === 1 ? '' : 's'}
                            </p>
                          )}
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          <p>{review.summary}</p>
                        </td>
                        <td className="px-4 py-3 text-gray-300">
                          {review.campaign?.name ?? `#${review.campaignId}`}
                        </td>
                        <td className="px-4 py-3 text-gray-400">
                          {review.campaign?.advertiser?.name ||
                            review.campaign?.advertiser?.email ||
                            '—'}
                        </td>
                        {!isPendingTab && (
                          <td className="px-4 py-3">
                            <span
                              className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(review.status)}`}>
                              {review.status}
                            </span>
                            {review.reason && (
                              <p
                                className="mt-1 max-w-[220px] truncate text-[11px] text-gray-500"
                                title={review.reason}>
                                {review.reason}
                              </p>
                            )}
                          </td>
                        )}
                        <td className="px-4 py-3 text-gray-400">
                          {new Date(
                            isPendingTab
                              ? review.submittedAt
                              : review.reviewedAt || review.submittedAt,
                          ).toLocaleString()}
                        </td>
                        <td
                          className="whitespace-nowrap px-4 py-3 text-right"
                          onClick={(e) => e.stopPropagation()}>
                          {isPendingTab ? (
                            <div className="inline-flex items-center justify-end gap-2">
                              <button
                                type="button"
                                disabled={actionId === review.id || bulkBusy}
                                onClick={() => handleApprove(review.id)}
                                className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                                {actionId === review.id ? 'Working…' : 'Approve'}
                              </button>
                              <button
                                type="button"
                                disabled={actionId === review.id || bulkBusy}
                                onClick={() => handleReject(review.id)}
                                className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50">
                                Reject
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => loadDetail(review.id)}
                              className="rounded-md border border-gray-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-[#1a1a1a]">
                              View
                            </button>
                          )}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          )}
        </>
      )}

      {modalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-start justify-center overflow-y-auto bg-black/50 p-4 sm:items-center"
          onClick={(e) => {
            if (e.target === e.currentTarget && !actionId && !bulkBusy) closeModal();
          }}>
          <div
            role="dialog"
            aria-modal="true"
            aria-labelledby="ad-review-detail-title"
            className="relative my-auto flex max-h-[calc(100dvh-2rem)] w-full max-w-2xl flex-col overflow-hidden rounded-xl border border-gray-800 bg-[#111111] shadow-xl">
            <div className="flex items-start justify-between gap-3 border-b border-gray-800 px-5 py-4">
              <div className="min-w-0 pr-8">
                <p className="text-xs font-semibold uppercase tracking-wide text-gray-500">
                  {detail ? reviewTypeLabel(detail.entityType) : 'Review'} details
                </p>
                <h2 id="ad-review-detail-title" className="mt-1 text-lg font-semibold text-white">
                  {detailLoading ? 'Loading…' : detail?.summary || 'Review details'}
                </h2>
                {detail && (
                  <div className="mt-1 flex flex-wrap items-center gap-2 text-xs text-gray-400">
                    <span
                      className={`inline-flex rounded-full px-2 py-0.5 text-[11px] font-semibold ${statusBadgeClass(detail.status)}`}>
                      {detail.status}
                    </span>
                    <span>Submitted {new Date(detail.submittedAt).toLocaleString()}</span>
                    {detail.reviewedAt && (
                      <span>· Reviewed {new Date(detail.reviewedAt).toLocaleString()}</span>
                    )}
                  </div>
                )}
              </div>
              <button
                type="button"
                onClick={closeModal}
                disabled={Boolean(actionId) || bulkBusy}
                className="absolute right-4 top-4 rounded-md p-1.5 text-gray-400 hover:bg-[#1a1a1a] hover:text-white disabled:opacity-50"
                aria-label="Close">
                <X className="h-5 w-5" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto px-5 py-4">
              {detailLoading && <p className="text-sm text-gray-400">Loading campaign details…</p>}

              {!detailLoading && detail && (
                <div className="space-y-5">
                  {detail.campaignMissing && (
                    <div className="rounded-md border border-amber-800/50 bg-amber-950/40 px-3 py-2 text-sm text-amber-300">
                      Campaign #{detail.campaignId} no longer exists.
                      {detail.status === 'PENDING'
                        ? ' Approve or Reject will clear this stale queue item.'
                        : ''}
                    </div>
                  )}

                  {detail.reason && (
                    <div className="rounded-md border border-gray-800 bg-[#161616] px-3 py-2 text-sm text-gray-300">
                      <span className="font-semibold text-white">Decision note: </span>
                      {detail.reason}
                    </div>
                  )}

                  {detail.campaign && (
                    <>
                      <section>
                        <h3 className="text-sm font-semibold text-white">Campaign</h3>
                        <dl className="mt-2 grid grid-cols-2 gap-x-3 gap-y-2 text-sm">
                          <div>
                            <dt className="text-gray-500">Name</dt>
                            <dd className="font-medium text-white">{detail.campaign.name}</dd>
                          </div>
                          <div>
                            <dt className="text-gray-500">Objective</dt>
                            <dd className="font-medium text-white">{detail.campaign.objective}</dd>
                          </div>
                          <div>
                            <dt className="text-gray-500">Status</dt>
                            <dd className="font-medium text-white">{detail.campaign.status}</dd>
                          </div>
                          {detail.campaign.contentCategory && detail.campaign.contentCategory !== 'GENERAL' && (
                            <div>
                              <dt className="text-gray-500">Content category</dt>
                              <dd className="mt-0.5">
                                <span
                                  className={`inline-flex items-center rounded-full px-2 py-0.5 text-xs font-semibold ${contentCategoryBadgeClass(detail.campaign.contentCategory)}`}
                                  title={
                                    PROHIBITED_AD_CONTENT_CATEGORIES.includes(detail.campaign.contentCategory)
                                      ? 'Prohibited category — should not have been submitted'
                                      : SENSITIVE_AD_CONTENT_CATEGORIES.includes(detail.campaign.contentCategory)
                                        ? 'Needs extra review'
                                        : undefined
                                  }>
                                  {contentCategoryLabel(detail.campaign.contentCategory)}
                                </span>
                              </dd>
                            </div>
                          )}
                          <div>
                            <dt className="text-gray-500">Advertiser</dt>
                            <dd className="font-medium text-white">
                              {detail.campaign.advertiser?.name ||
                                detail.campaign.advertiser?.email ||
                                '—'}
                            </dd>
                          </div>
                        </dl>
                      </section>

                      {visibleAdSets(detail).map((adSet) => (
                        <section
                          key={adSet.id}
                          className="rounded-lg border border-gray-800 bg-[#161616] p-3">
                          <h3 className="text-sm font-semibold text-white">Ad set · {adSet.name}</h3>
                          <p className="mt-1 text-xs text-gray-400">
                            {formatMoney(adSet.dailyBudget, adSet.currency)} / day · {adSet.status}
                          </p>
                          {adSet.targeting && (
                            <p className="mt-2 text-xs text-gray-400">
                              Ages {adSet.targeting.ageMin}–{adSet.targeting.ageMax}
                              {adSet.targeting.genders.length
                                ? ` · ${adSet.targeting.genders.join(', ')}`
                                : ''}
                              {adSet.targeting.locations.length
                                ? ` · ${adSet.targeting.locations.join(', ')}`
                                : ''}
                              {adSet.targeting.interests.length
                                ? ` · ${adSet.targeting.interests.join(', ')}`
                                : ''}
                            </p>
                          )}
                          <div className="mt-3 space-y-3">
                            {adSet.ads.map((ad) => (
                              <div
                                key={ad.id}
                                className="rounded-md border border-gray-800 bg-[#111111] p-3">
                                <div className="flex gap-3">
                                  {ad.mediaUrl ? (
                                    ad.creativeType === 'VIDEO_AD' ? (
                                      <video
                                        src={ad.mediaUrl}
                                        className="h-24 w-32 shrink-0 rounded bg-black object-cover"
                                        controls
                                      />
                                    ) : (
                                      // eslint-disable-next-line @next/next/no-img-element
                                      <img
                                        src={ad.mediaUrl}
                                        alt=""
                                        className="h-24 w-32 shrink-0 rounded object-cover"
                                      />
                                    )
                                  ) : (
                                    <div className="flex h-24 w-32 shrink-0 items-center justify-center rounded bg-gray-800 text-xs text-gray-500">
                                      No media
                                    </div>
                                  )}
                                  <div className="min-w-0">
                                    <p className="text-sm font-semibold text-white">{ad.name}</p>
                                    <p className="text-sm text-gray-300">{ad.headline || '—'}</p>
                                    {ad.description && (
                                      <p className="mt-1 line-clamp-3 text-xs text-gray-400">
                                        {ad.description}
                                      </p>
                                    )}
                                    <p className="mt-1 text-xs text-sky-400">
                                      {ad.ctaText || 'CTA'}
                                      {ad.ctaUrl ? ` → ${ad.ctaUrl}` : ''}
                                    </p>
                                  </div>
                                </div>
                              </div>
                            ))}
                          </div>
                        </section>
                      ))}
                    </>
                  )}
                </div>
              )}
            </div>

            {detail && !detailLoading && (
              <div className="flex flex-wrap items-center justify-end gap-2 border-t border-gray-800 px-5 py-4">
                <button
                  type="button"
                  onClick={closeModal}
                  disabled={Boolean(actionId) || bulkBusy}
                  className="rounded-md border border-gray-700 bg-[#111111] px-3 py-1.5 text-xs font-semibold text-gray-300 hover:bg-[#1a1a1a] disabled:opacity-50">
                  Close
                </button>
                {detail.status === 'PENDING' && (
                  <>
                    <button
                      type="button"
                      disabled={actionId === detail.id || bulkBusy}
                      onClick={() => handleRequestChanges(detail.id)}
                      className="rounded-md border border-sky-800/60 bg-sky-950/40 px-3 py-1.5 text-xs font-semibold text-sky-300 hover:bg-sky-950/70 disabled:opacity-50">
                      Request changes
                    </button>
                    <button
                      type="button"
                      disabled={actionId === detail.id || bulkBusy}
                      onClick={() => handleReject(detail.id)}
                      className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-red-500 disabled:opacity-50">
                      Reject
                    </button>
                    <button
                      type="button"
                      disabled={actionId === detail.id || bulkBusy}
                      onClick={() => handleApprove(detail.id)}
                      className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-emerald-500 disabled:opacity-50">
                      {actionId === detail.id ? 'Working…' : 'Approve'}
                    </button>
                  </>
                )}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}
