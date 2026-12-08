'use client';

import { useCallback, useEffect, useState } from 'react';
import {
  CheckCircle,
  XCircle,
  Tv,
  User,
  ExternalLink,
  Facebook,
  Youtube,
  Instagram,
} from 'lucide-react';

type RequestStatus = 'PENDING' | 'APPROVED' | 'REJECTED';

interface ChannelRequestItem {
  id: number;
  name: string;
  handle: string;
  about: string | null;
  category: string;
  avatarUrl: string | null;
  bannerUrl: string | null;
  facebookUrl: string | null;
  youtubeUrl: string | null;
  instagramUrl: string | null;
  tiktokUrl: string | null;
  otherUrls: string | null;
  status: RequestStatus;
  createdAt: string;
  reviewedAt: string | null;
  rejectionReason: string | null;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    username: string | null;
    profilePhoto: string | null;
    phoneNumber: string | null;
    bio: string | null;
    createdAt: string;
  };
}

interface Counts {
  pending: number;
  approved: number;
  rejected: number;
}

const TABS: { id: RequestStatus; label: string }[] = [
  { id: 'PENDING', label: 'Pending' },
  { id: 'APPROVED', label: 'Approved' },
  { id: 'REJECTED', label: 'Rejected' },
];

const STATUS_STYLES: Record<RequestStatus, string> = {
  PENDING: 'bg-amber-950 text-amber-400 border border-amber-800/50',
  APPROVED: 'bg-emerald-950 text-emerald-400 border border-emerald-800/50',
  REJECTED: 'bg-red-950 text-red-400 border border-red-800/50',
};

function formatCategory(category: string) {
  return category
    .toLowerCase()
    .split('_')
    .map((word) => word.charAt(0).toUpperCase() + word.slice(1))
    .join(' ');
}

export function ChannelRequests() {
  const [activeTab, setActiveTab] = useState<RequestStatus>('PENDING');
  const [requests, setRequests] = useState<ChannelRequestItem[]>([]);
  const [counts, setCounts] = useState<Counts>({ pending: 0, approved: 0, rejected: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [actionId, setActionId] = useState<number | null>(null);
  const [rejectingId, setRejectingId] = useState<number | null>(null);
  const [rejectReason, setRejectReason] = useState('');

  const fetchRequests = useCallback(async (status: RequestStatus) => {
    setLoading(true);
    setError('');
    try {
      const res = await fetch(`/api/admin/channel-requests?status=${status}`);
      const data = await res.json();
      if (!res.ok) {
        setError(data.error || 'Failed to load channel requests');
        setRequests([]);
        return;
      }
      setRequests(data.requests ?? []);
      setCounts(data.counts ?? { pending: 0, approved: 0, rejected: 0 });
    } catch {
      setError('An error occurred while loading channel requests');
      setRequests([]);
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchRequests(activeTab);
  }, [activeTab, fetchRequests]);

  const tabCount = (status: RequestStatus) => {
    if (status === 'PENDING') return counts.pending;
    if (status === 'APPROVED') return counts.approved;
    return counts.rejected;
  };

  const handleApprove = async (id: number) => {
    setActionId(id);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/admin/channel-requests/${id}/approve`, { method: 'POST' });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || 'Approval failed');
        return;
      }
      setSuccess('Channel approved and created.');
      await fetchRequests(activeTab);
    } catch {
      setError('Approval failed');
    } finally {
      setActionId(null);
    }
  };

  const handleReject = async (id: number) => {
    setActionId(id);
    setError('');
    setSuccess('');
    try {
      const res = await fetch(`/api/admin/channel-requests/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason: rejectReason }),
      });
      const data = await res.json();
      if (!res.ok || data.error) {
        setError(data.error || 'Rejection failed');
        return;
      }
      setSuccess('Request rejected.');
      setRejectingId(null);
      setRejectReason('');
      await fetchRequests(activeTab);
    } catch {
      setError('Rejection failed');
    } finally {
      setActionId(null);
    }
  };

  return (
    <div className="space-y-6 p-6">
      <div className="border-b border-gray-800 pb-4">
        <h2 className="flex items-center gap-2 text-xl font-bold text-white">
          <Tv className="h-5 w-5 text-sky-400" />
          Channel Review
        </h2>
        <p className="mt-1 text-xs text-gray-400">
          Review new channel applications with full creator and channel details. Approve to create the
          channel, or reject with a reason.
        </p>
      </div>

      <div className="flex flex-wrap gap-2 border-b border-gray-800">
        {TABS.map((tab) => (
          <button
            key={tab.id}
            type="button"
            onClick={() => {
              setActiveTab(tab.id);
              setRejectingId(null);
              setRejectReason('');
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
                activeTab === tab.id
                  ? 'bg-emerald-950 text-emerald-400'
                  : 'bg-[#1a1a1a] text-gray-400'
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
        <p className="text-sm text-gray-400">Loading channel requests...</p>
      ) : requests.length === 0 ? (
        <div className="rounded-xl border border-gray-800 bg-[#111111] p-12 text-center text-gray-500">
          No {activeTab.toLowerCase()} channel requests.
        </div>
      ) : (
        <div className="space-y-4">
          {requests.map((req) => (
            <div key={req.id} className="overflow-hidden rounded-xl border border-gray-800 bg-[#111111]">
              {req.bannerUrl && (
                <img src={req.bannerUrl} alt="" className="h-36 w-full object-cover" />
              )}

              <div className="p-5">
                <div className="flex flex-col gap-4 lg:flex-row lg:items-start">
                  <div className="flex h-16 w-16 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-800">
                    {req.avatarUrl ? (
                      <img src={req.avatarUrl} alt={req.name} className="h-full w-full object-cover" />
                    ) : (
                      <span className="text-lg font-semibold text-gray-400">
                        {req.name.charAt(0).toUpperCase()}
                      </span>
                    )}
                  </div>

                  <div className="min-w-0 flex-1">
                    <div className="flex flex-wrap items-center gap-2">
                      <h3 className="text-lg font-semibold text-white">{req.name}</h3>
                      <span className="text-sm text-gray-500">@{req.handle}</span>
                      <span className={`rounded-full px-2.5 py-0.5 text-[10px] font-semibold uppercase ${STATUS_STYLES[req.status]}`}>
                        {req.status.toLowerCase()}
                      </span>
                      <span className="rounded bg-[#1a1a1a] px-2 py-0.5 text-xs text-gray-400">
                        {formatCategory(req.category)}
                      </span>
                    </div>
                    {req.about && <p className="mt-2 text-sm text-gray-400">{req.about}</p>}
                  </div>

                  {req.status === 'PENDING' && (
                    <div className="flex shrink-0 flex-wrap gap-2">
                      <button
                        type="button"
                        onClick={() => {
                          setRejectingId(req.id);
                          setRejectReason('');
                        }}
                        disabled={actionId === req.id}
                        className="flex items-center gap-1.5 rounded-lg border border-red-800/60 bg-red-900/20 px-3 py-1.5 text-xs text-red-400 hover:bg-red-900/40 disabled:opacity-50"
                      >
                        <XCircle className="h-3.5 w-3.5" />
                        Reject
                      </button>
                      <button
                        type="button"
                        onClick={() => handleApprove(req.id)}
                        disabled={actionId === req.id}
                        className="flex items-center gap-1.5 rounded-lg border border-emerald-800/60 bg-emerald-900/20 px-3 py-1.5 text-xs text-emerald-400 hover:bg-emerald-900/40 disabled:opacity-50"
                      >
                        <CheckCircle className="h-3.5 w-3.5" />
                        {actionId === req.id ? 'Working...' : 'Approve'}
                      </button>
                    </div>
                  )}
                </div>

                <div className="mt-5 grid gap-4 border-t border-gray-800 pt-4 lg:grid-cols-2">
                  <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
                    <p className="mb-3 flex items-center gap-1.5 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      <User className="h-3.5 w-3.5" />
                      Requester
                    </p>
                    <div className="flex items-start gap-3">
                      <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full bg-gray-800">
                        {req.user.profilePhoto ? (
                          <img
                            src={req.user.profilePhoto}
                            alt=""
                            className="h-full w-full object-cover"
                          />
                        ) : (
                          <span className="text-xs font-semibold text-gray-400">
                            {(req.user.name || req.user.username || 'U').charAt(0).toUpperCase()}
                          </span>
                        )}
                      </div>
                      <dl className="grid min-w-0 flex-1 grid-cols-1 gap-1 text-sm">
                        <div>
                          <dt className="text-[11px] text-gray-500">Name</dt>
                          <dd className="text-gray-200">{req.user.name || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-gray-500">Username</dt>
                          <dd className="text-gray-200">
                            {req.user.username ? `@${req.user.username}` : '—'}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-gray-500">Email</dt>
                          <dd className="truncate text-gray-200">{req.user.email || '—'}</dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-gray-500">Phone</dt>
                          <dd className="text-gray-200">{req.user.phoneNumber || '—'}</dd>
                        </div>
                        {req.user.bio && (
                          <div>
                            <dt className="text-[11px] text-gray-500">Bio</dt>
                            <dd className="text-gray-300">{req.user.bio}</dd>
                          </div>
                        )}
                        <div>
                          <dt className="text-[11px] text-gray-500">Account created</dt>
                          <dd className="text-gray-400">
                            {new Date(req.user.createdAt).toLocaleString()}
                          </dd>
                        </div>
                        <div>
                          <dt className="text-[11px] text-gray-500">User ID</dt>
                          <dd className="truncate font-mono text-[11px] text-gray-500">{req.user.id}</dd>
                        </div>
                      </dl>
                    </div>
                  </div>

                  <div className="rounded-lg border border-gray-800 bg-[#161616] p-4">
                    <p className="mb-3 text-[10px] font-semibold uppercase tracking-wide text-gray-500">
                      Channel details
                    </p>
                    <dl className="grid grid-cols-1 gap-2 text-sm">
                      <div>
                        <dt className="text-[11px] text-gray-500">Handle</dt>
                        <dd className="text-gray-200">@{req.handle}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-gray-500">Category</dt>
                        <dd className="text-gray-200">{formatCategory(req.category)}</dd>
                      </div>
                      <div>
                        <dt className="text-[11px] text-gray-500">Submitted</dt>
                        <dd className="text-gray-400">{new Date(req.createdAt).toLocaleString()}</dd>
                      </div>
                      {req.reviewedAt && (
                        <div>
                          <dt className="text-[11px] text-gray-500">Reviewed</dt>
                          <dd className="text-gray-400">{new Date(req.reviewedAt).toLocaleString()}</dd>
                        </div>
                      )}
                      {req.rejectionReason && (
                        <div>
                          <dt className="text-[11px] text-gray-500">Rejection reason</dt>
                          <dd className="text-red-300">{req.rejectionReason}</dd>
                        </div>
                      )}
                    </dl>

                    <div className="mt-3 space-y-1.5 text-sm">
                      {req.facebookUrl && (
                        <a
                          href={req.facebookUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 truncate text-sky-400 hover:underline"
                        >
                          <Facebook className="h-3.5 w-3.5 shrink-0" />
                          {req.facebookUrl}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                      {req.youtubeUrl && (
                        <a
                          href={req.youtubeUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 truncate text-sky-400 hover:underline"
                        >
                          <Youtube className="h-3.5 w-3.5 shrink-0" />
                          {req.youtubeUrl}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                      {req.instagramUrl && (
                        <a
                          href={req.instagramUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 truncate text-sky-400 hover:underline"
                        >
                          <Instagram className="h-3.5 w-3.5 shrink-0" />
                          {req.instagramUrl}
                          <ExternalLink className="h-3 w-3 shrink-0" />
                        </a>
                      )}
                      {req.tiktokUrl && (
                        <a
                          href={req.tiktokUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="flex items-center gap-2 truncate text-sky-400 hover:underline"
                        >
                          <ExternalLink className="h-3.5 w-3.5 shrink-0" />
                          {req.tiktokUrl}
                        </a>
                      )}
                      {req.otherUrls && (
                        <p className="break-all text-gray-400">
                          <span className="text-gray-500">Other: </span>
                          {req.otherUrls}
                        </p>
                      )}
                      {!req.facebookUrl &&
                        !req.youtubeUrl &&
                        !req.instagramUrl &&
                        !req.tiktokUrl &&
                        !req.otherUrls && (
                          <p className="text-xs text-gray-600">No social links provided.</p>
                        )}
                    </div>
                  </div>
                </div>

                {rejectingId === req.id && (
                  <div className="mt-4 border-t border-gray-800 pt-4">
                    <label className="mb-1 block text-sm text-gray-400">Rejection reason (optional)</label>
                    <input
                      type="text"
                      value={rejectReason}
                      onChange={(e) => setRejectReason(e.target.value)}
                      placeholder="e.g. Insufficient information provided"
                      className="w-full rounded-lg border border-gray-700 bg-[#1a1a1a] px-3 py-2 text-sm text-white focus:border-red-500 focus:outline-none"
                    />
                    <div className="mt-3 flex gap-2">
                      <button
                        type="button"
                        onClick={() => setRejectingId(null)}
                        className="rounded-lg border border-gray-700 px-4 py-1.5 text-sm text-gray-400 hover:bg-gray-800"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        onClick={() => handleReject(req.id)}
                        disabled={actionId === req.id}
                        className="rounded-lg bg-red-900/40 px-4 py-1.5 text-sm text-red-400 hover:bg-red-900/60 disabled:opacity-50"
                      >
                        {actionId === req.id ? 'Working...' : 'Confirm Reject'}
                      </button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
