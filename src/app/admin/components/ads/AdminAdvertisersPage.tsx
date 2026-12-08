'use client';

import { useCallback, useEffect, useState } from 'react';

type Status = 'PENDING_REVIEW' | 'APPROVED' | 'REJECTED' | 'SUSPENDED' | 'DRAFT' | '';

type Account = {
  id: string;
  businessName: string;
  status: string;
  balance: number;
  currency: string;
  rejectionReason: string | null;
  website: string | null;
  country: string | null;
  category: string | null;
  contactEmail: string | null;
  owner: { id: string; name: string | null; email: string | null; username: string | null };
  verifications: Array<{
    id: string;
    status: string;
    submittedAt: string;
    businessRegistrationDoc: string | null;
    idType: 'national_id' | 'passport' | 'drivers_license' | null;
    idDocumentFront: string | null;
    idDocumentBack: string | null;
    taxIdNumber: string | null;
    taxRegistrationDoc: string | null;
    notes: string | null;
  }>;
};

function idTypeLabel(idType: 'national_id' | 'passport' | 'drivers_license') {
  if (idType === 'national_id') return 'National ID';
  if (idType === 'drivers_license') return "Driver’s license";
  return 'Passport';
}

export default function AdminAdvertisersPage() {
  const [tab, setTab] = useState<Status>('PENDING_REVIEW');
  const [accounts, setAccounts] = useState<Account[]>([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, rejected: 0, suspended: 0 });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');
  const [busyId, setBusyId] = useState<string | null>(null);
  const [creditAmount, setCreditAmount] = useState<Record<string, string>>({});

  const load = useCallback(async () => {
    setLoading(true);
    setError('');
    try {
      const q = tab ? `?status=${tab}` : '';
      const res = await fetch(`/api/admin/ads/advertisers${q}`);
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || json.error || 'Failed to load');
        return;
      }
      const payload = json.data || json;
      setAccounts(payload.accounts || []);
      setCounts(payload.counts || { pending: 0, approved: 0, rejected: 0, suspended: 0 });
    } finally {
      setLoading(false);
    }
  }, [tab]);

  useEffect(() => {
    void load();
  }, [load]);

  async function act(accountId: string, action: 'approve' | 'reject' | 'suspend' | 'credit') {
    setBusyId(accountId);
    setError('');
    try {
      const body: Record<string, unknown> = { accountId, action };
      if (action === 'reject' || action === 'suspend') {
        const reason = window.prompt('Reason') || '';
        if (!reason.trim()) return;
        body.reason = reason;
      }
      if (action === 'credit') {
        const amount = Number(creditAmount[accountId] || '0');
        if (!(amount > 0)) {
          setError('Enter a credit amount');
          return;
        }
        body.amount = amount;
        body.note = 'Admin prepaid credit';
      }
      const res = await fetch('/api/admin/ads/advertisers', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error?.message || json.error || 'Action failed');
        return;
      }
      await load();
    } finally {
      setBusyId(null);
    }
  }

  const tabs: { id: Status; label: string; count?: number }[] = [
    { id: 'PENDING_REVIEW', label: 'Pending', count: counts.pending },
    { id: 'APPROVED', label: 'Approved', count: counts.approved },
    { id: 'REJECTED', label: 'Rejected', count: counts.rejected },
    { id: 'SUSPENDED', label: 'Suspended', count: counts.suspended },
  ];

  return (
    <div className="space-y-6 p-6">
      <div className="border-b border-gray-800 pb-4">
        <h1 className="text-xl font-bold text-white">Advertiser Accounts</h1>
        <p className="mt-1 text-xs text-gray-400">
          KYC approval and prepaid wallet credits. Ads only serve for approved accounts with balance.
        </p>
      </div>

      {error && (
        <div className="rounded-lg border border-red-800/50 bg-red-950/40 px-4 py-3 text-sm text-red-300">
          {error}
        </div>
      )}

      <div className="inline-flex rounded-lg border border-gray-800 bg-[#111111] p-1">
        {tabs.map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`rounded-md px-3 py-1.5 text-sm font-semibold ${
              tab === t.id ? 'bg-emerald-600 text-white' : 'text-gray-400 hover:bg-[#1a1a1a] hover:text-white'
            }`}>
            {t.label}
            {typeof t.count === 'number' && (
              <span className="ml-1.5 text-[10px] opacity-80">{t.count}</span>
            )}
          </button>
        ))}
      </div>

      {loading ? (
        <p className="text-sm text-gray-400">Loading…</p>
      ) : accounts.length === 0 ? (
        <div className="rounded-xl border border-dashed border-gray-800 bg-[#111111] p-10 text-center text-sm text-gray-500">
          No accounts in this tab.
        </div>
      ) : (
        <div className="space-y-4">
          {accounts.map((a) => (
            <div key={a.id} className="rounded-xl border border-gray-800 bg-[#111111] p-5">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <h2 className="text-lg font-semibold text-white">{a.businessName}</h2>
                  <p className="text-sm text-gray-400">
                    {a.owner.name || a.owner.username || a.owner.email} · {a.contactEmail || '—'}
                  </p>
                  <p className="mt-1 text-xs text-gray-500">
                    {[a.category, a.country, a.website].filter(Boolean).join(' · ') || 'No profile extras'}
                  </p>
                  <p className="mt-2 text-sm font-medium text-gray-200">
                    Balance:{' '}
                    {new Intl.NumberFormat(undefined, {
                      style: 'currency',
                      currency: a.currency || 'USD',
                    }).format(a.balance)}
                  </p>
                  {a.rejectionReason && (
                    <p className="mt-1 text-xs text-red-400">{a.rejectionReason}</p>
                  )}
                </div>
                <div className="flex flex-wrap gap-2">
                  {a.status === 'PENDING_REVIEW' && (
                    <>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void act(a.id, 'approve')}
                        className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                        Approve
                      </button>
                      <button
                        type="button"
                        disabled={busyId === a.id}
                        onClick={() => void act(a.id, 'reject')}
                        className="rounded-md bg-red-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                        Reject
                      </button>
                    </>
                  )}
                  {a.status === 'APPROVED' && (
                    <button
                      type="button"
                      disabled={busyId === a.id}
                      onClick={() => void act(a.id, 'suspend')}
                      className="rounded-md border border-gray-700 px-3 py-1.5 text-xs font-semibold text-gray-300 disabled:opacity-50">
                      Suspend
                    </button>
                  )}
                </div>
              </div>

              {a.verifications?.length > 0 && (
                <div className="mt-3 space-y-3">
                  {a.verifications.map((v) => (
                    <div key={v.id} className="rounded-lg border border-gray-800 bg-[#161616] p-3 text-xs text-gray-300">
                      <div className="mb-1.5 flex items-center gap-2">
                        <span className="font-semibold text-white">KYC submission</span>
                        <span
                          className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wide ${
                            v.status === 'APPROVED'
                              ? 'bg-emerald-950 text-emerald-400'
                              : v.status === 'REJECTED'
                                ? 'bg-red-950 text-red-400'
                                : 'bg-amber-950 text-amber-400'
                          }`}>
                          {v.status}
                        </span>
                        <span className="text-gray-500">{new Date(v.submittedAt).toLocaleDateString()}</span>
                      </div>
                      <ul className="space-y-1">
                        <li>
                          Business registration:{' '}
                          {v.businessRegistrationDoc ? (
                            <a
                              className="text-sky-400 underline"
                              href={v.businessRegistrationDoc}
                              target="_blank"
                              rel="noreferrer">
                              view document
                            </a>
                          ) : (
                            <span className="text-gray-500">not provided</span>
                          )}
                        </li>
                        <li>
                          ID ({v.idType ? idTypeLabel(v.idType) : 'type not set'}):{' '}
                          {v.idDocumentFront ? (
                            <a className="text-sky-400 underline" href={v.idDocumentFront} target="_blank" rel="noreferrer">
                              front
                            </a>
                          ) : (
                            <span className="text-gray-500">no front</span>
                          )}
                          {v.idType !== 'passport' && (
                            <>
                              {' · '}
                              {v.idDocumentBack ? (
                                <a
                                  className="text-sky-400 underline"
                                  href={v.idDocumentBack}
                                  target="_blank"
                                  rel="noreferrer">
                                  back
                                </a>
                              ) : (
                                <span className="text-gray-500">no back</span>
                              )}
                            </>
                          )}
                        </li>
                        <li>
                          Tax ID: {v.taxIdNumber || <span className="text-gray-500">not provided</span>}
                          {v.taxRegistrationDoc ? (
                            <>
                              {' · '}
                              <a
                                className="text-sky-400 underline"
                                href={v.taxRegistrationDoc}
                                target="_blank"
                                rel="noreferrer">
                                view document
                              </a>
                            </>
                          ) : null}
                        </li>
                      </ul>
                      {v.notes && <p className="mt-1.5 text-gray-500">Notes: {v.notes}</p>}
                    </div>
                  ))}
                </div>
              )}

              {(a.status === 'APPROVED' || a.status === 'PENDING_REVIEW') && (
                <div className="mt-3 flex flex-wrap items-center gap-2">
                  <input
                    type="number"
                    min="1"
                    step="1"
                    placeholder="Credit $"
                    className="w-28 rounded-md border border-gray-700 bg-[#1a1a1a] px-2 py-1.5 text-sm text-white"
                    value={creditAmount[a.id] || ''}
                    onChange={(e) => setCreditAmount((m) => ({ ...m, [a.id]: e.target.value }))}
                  />
                  <button
                    type="button"
                    disabled={busyId === a.id}
                    onClick={() => void act(a.id, 'credit')}
                    className="rounded-md bg-emerald-600 px-3 py-1.5 text-xs font-semibold text-white disabled:opacity-50">
                    Credit wallet
                  </button>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </div>
  );
}
