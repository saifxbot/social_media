'use client';

import { useState } from 'react';
import { useQuery, useMutation, useQueryClient } from '@tanstack/react-query';
import { CheckCircle, XCircle, Clock, User, Building2, ShieldCheck } from 'lucide-react';
import { useToast } from '@/hooks/useToast';

interface BusinessPageRequestItem {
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
  createdAt: string;
  owner: {
    id: string;
    name: string | null;
    email: string | null;
    username: string | null;
    profilePhoto: string | null;
  };
}

async function fetchPendingPages(): Promise<{ pages: BusinessPageRequestItem[] }> {
  const res = await fetch('/api/admin/business-pages');
  if (!res.ok) throw new Error('Failed to fetch');
  return res.json();
}

export function BusinessPageRequests() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();
  const [rejectingId, setRejectingId] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const { data, isLoading } = useQuery({
    queryKey: ['business-page-requests'],
    queryFn: fetchPendingPages,
  });

  const approveMutation = useMutation({
    mutationFn: (id: string) =>
      fetch(`/api/admin/business-pages/${id}/approve`, { method: 'POST' }).then((r) => r.json()),
    onSuccess: (data) => {
      if (data.error) {
        showToast({ type: 'error', title: data.error });
      } else {
        showToast({ type: 'success', title: 'Business page approved.' });
        queryClient.invalidateQueries({ queryKey: ['business-page-requests'] });
      }
    },
    onError: () => showToast({ type: 'error', title: 'Approval failed.' }),
  });

  const rejectMutation = useMutation({
    mutationFn: ({ id, reason }: { id: string; reason: string }) =>
      fetch(`/api/admin/business-pages/${id}/reject`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason }),
      }).then((r) => r.json()),
    onSuccess: (data) => {
      if (data.error) {
        showToast({ type: 'error', title: data.error });
      } else {
        showToast({ type: 'success', title: 'Business page rejected.' });
        setRejectingId(null);
        setRejectReason('');
        queryClient.invalidateQueries({ queryKey: ['business-page-requests'] });
      }
    },
    onError: () => showToast({ type: 'error', title: 'Rejection failed.' }),
  });

  if (isLoading) {
    return (
      <div className="flex h-64 items-center justify-center">
        <div className="h-8 w-8 animate-spin rounded-full border-4 border-blue-500 border-t-transparent" />
      </div>
    );
  }

  const pages = data?.pages ?? [];

  return (
    <div className="space-y-6 p-6">
      <div className="flex items-center gap-3">
        <Clock className="h-6 w-6 text-blue-400" />
        <h2 className="text-xl font-semibold text-white">Business Page Requests</h2>
        <span className="rounded-full bg-blue-600/20 px-3 py-0.5 text-sm text-blue-400">
          {pages.length} pending
        </span>
      </div>

      {pages.length === 0 ? (
        <div className="flex h-48 items-center justify-center rounded-xl border border-gray-800 bg-[#111111] text-gray-500">
          No pending business page requests.
        </div>
      ) : (
        <div className="space-y-4">
          {pages.map((page) => (
            <div key={page.id} className="rounded-xl border border-gray-800 bg-[#111111] p-5">
              <div className="flex items-start gap-4">
                <div className="flex h-14 w-14 shrink-0 items-center justify-center overflow-hidden rounded-xl bg-gray-800">
                  {page.logo ? (
                    <img src={page.logo} alt={page.name} className="h-full w-full object-cover" />
                  ) : (
                    <Building2 className="h-6 w-6 text-gray-500" />
                  )}
                </div>

                <div className="min-w-0 flex-1">
                  <div className="flex flex-wrap items-center gap-2">
                    <p className="font-semibold text-white">{page.name}</p>
                    <span className="rounded bg-gray-700/50 px-2 py-0.5 text-xs text-gray-400">
                      {page.category}
                    </span>
                    {page.halalCertified && (
                      <span className="inline-flex items-center gap-1 rounded bg-emerald-900/40 px-2 py-0.5 text-xs text-emerald-400">
                        <ShieldCheck className="h-3 w-3" />
                        Halal
                      </span>
                    )}
                  </div>

                  <div className="mt-1 flex items-center gap-1.5 text-sm text-gray-500">
                    <User className="h-3.5 w-3.5" />
                    <span>{page.owner.name ?? page.owner.username ?? page.owner.email}</span>
                    {page.owner.email && <span className="text-gray-600">({page.owner.email})</span>}
                  </div>

                  {(page.about || page.bio) && (
                    <p className="mt-2 line-clamp-2 text-sm text-gray-400">{page.about || page.bio}</p>
                  )}
                </div>

                <div className="flex shrink-0 gap-2">
                  <button
                    type="button"
                    onClick={() => setExpandedId(expandedId === page.id ? null : page.id)}
                    className="rounded-lg border border-gray-700 px-3 py-1.5 text-xs text-gray-400 hover:bg-gray-800"
                  >
                    {expandedId === page.id ? 'Less' : 'Details'}
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      setRejectingId(page.id);
                      setRejectReason('');
                    }}
                    disabled={rejectMutation.isPending || approveMutation.isPending}
                    className="flex items-center gap-1.5 rounded-lg border border-red-800/60 bg-red-900/20 px-3 py-1.5 text-xs text-red-400 hover:bg-red-900/40 disabled:opacity-50"
                  >
                    <XCircle className="h-3.5 w-3.5" />
                    Reject
                  </button>
                  <button
                    type="button"
                    onClick={() => approveMutation.mutate(page.id)}
                    disabled={approveMutation.isPending || rejectMutation.isPending}
                    className="flex items-center gap-1.5 rounded-lg border border-green-800/60 bg-green-900/20 px-3 py-1.5 text-xs text-green-400 hover:bg-green-900/40 disabled:opacity-50"
                  >
                    <CheckCircle className="h-3.5 w-3.5" />
                    Approve
                  </button>
                </div>
              </div>

              {expandedId === page.id && (
                <div className="mt-4 border-t border-gray-800 pt-4">
                  {page.coverPhoto && (
                    <img
                      src={page.coverPhoto}
                      alt="Cover"
                      className="mb-3 h-32 w-full rounded-lg object-cover"
                    />
                  )}
                  <div className="grid grid-cols-1 gap-x-6 gap-y-2 text-sm sm:grid-cols-2">
                    {page.location && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Location</span>
                        <span>{page.location}</span>
                      </div>
                    )}
                    {page.address && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Address</span>
                        <span>{page.address}</span>
                      </div>
                    )}
                    {page.phone && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Phone</span>
                        <span>{page.phone}</span>
                      </div>
                    )}
                    {page.website && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Website</span>
                        <a
                          href={page.website}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="truncate text-blue-400 hover:underline"
                        >
                          {page.website}
                        </a>
                      </div>
                    )}
                    {page.openHours && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Hours</span>
                        <span>{page.openHours}</span>
                      </div>
                    )}
                    {page.halalCertificateNo && (
                      <div className="flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Halal cert #</span>
                        <span>{page.halalCertificateNo}</span>
                      </div>
                    )}
                    {page.ourValues?.length > 0 && (
                      <div className="col-span-full flex gap-2 text-gray-400">
                        <span className="shrink-0 text-gray-600">Values</span>
                        <span>{page.ourValues.join(', ')}</span>
                      </div>
                    )}
                  </div>
                  <div className="mt-4 rounded-lg border border-gray-800 bg-gray-900/50 p-3">
                    <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-gray-500">
                      Verification documents
                    </p>
                    <div className="flex flex-col gap-2 text-sm">
                      <div className="text-gray-400">
                        <span className="text-gray-600">Name on ID</span>{' '}
                        {page.nationalIdFullName ?? '—'}
                        {page.nationalIdFullName && page.owner.name && (
                          <span className="text-gray-600"> (account: {page.owner.name})</span>
                        )}
                      </div>
                      {page.nationalIdUrl ? (
                        <a
                          href={page.nationalIdUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline"
                        >
                          National ID / Passport
                        </a>
                      ) : (
                        <span className="text-gray-600">National ID / Passport — not provided</span>
                      )}
                      {page.businessLicenseUrl ? (
                        <a
                          href={page.businessLicenseUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline"
                        >
                          Business License
                        </a>
                      ) : (
                        <span className="text-gray-600">Business License — not provided (optional)</span>
                      )}
                      {page.shareRegisterUrl ? (
                        <a
                          href={page.shareRegisterUrl}
                          target="_blank"
                          rel="noopener noreferrer"
                          className="text-blue-400 hover:underline"
                        >
                          Share Register
                        </a>
                      ) : (
                        <span className="text-gray-600">Share Register — not provided (optional)</span>
                      )}
                    </div>
                  </div>
                  <p className="mt-2 text-xs text-gray-600">
                    Submitted {new Date(page.createdAt).toLocaleString()}
                  </p>
                </div>
              )}

              {rejectingId === page.id && (
                <div className="mt-4 border-t border-gray-800 pt-4">
                  <label className="mb-1 block text-sm text-gray-400">Rejection reason (optional)</label>
                  <input
                    type="text"
                    value={rejectReason}
                    onChange={(e) => setRejectReason(e.target.value)}
                    placeholder="e.g. Incomplete business information"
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
                      onClick={() => rejectMutation.mutate({ id: page.id, reason: rejectReason })}
                      disabled={rejectMutation.isPending}
                      className="rounded-lg bg-red-900/40 px-4 py-1.5 text-sm text-red-400 hover:bg-red-900/60 disabled:opacity-50"
                    >
                      Confirm Reject
                    </button>
                  </div>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
