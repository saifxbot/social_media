'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import Link from 'next/link';
import {
  Check,
  Copy,
  CreditCard,
  LineChart,
  Pencil,
  Users,
  Wallet,
  X,
} from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ALL_CURRENCY_OPTIONS, currencyOptionLabel, formatAdsMoney } from '@/lib/formatPrice';
import {
  ADVERTISER_BUSINESS_CATEGORIES,
  KNOWN_ADVERTISER_BUSINESS_CATEGORIES,
  translateAdvertiserCategory,
} from '@/lib/ads/advertiserCategories';
import { useToast } from '@/hooks/useToast';
import { cn } from '@/lib/cn';
import { useLocale, useTranslations } from 'next-intl';
import {
  AmanahBadge,
  AmanahBusinessStatCard,
  AmanahButton,
  AmanahChip,
  AmanahInput,
  AmanahSelect,
  AmanahTextarea,
  AmanahTypography,
} from '@/components/shared/amanah';

type WalletTxn = {
  id: string;
  type: string;
  amount: number;
  status: string;
  createdAt: string;
  note: string | null;
  provider?: string | null;
};

type WalletSeriesPoint = {
  date: string;
  label: string;
  spend: number;
  topUp: number;
};

type AccountMember = {
  id: string;
  role: 'OWNER' | 'EDITOR' | 'VIEWER';
  userId: string;
  createdAt: string;
  user: {
    id: string;
    name: string | null;
    email: string | null;
    username: string | null;
  };
};

type AccountPayload = {
  account: {
    id: string;
    businessName: string;
    website: string | null;
    country: string | null;
    category: string | null;
    contactEmail: string | null;
    contactPhone: string | null;
    status: string;
    rejectionReason: string | null;
    profileCreatedAt: string | null;
    balance: number;
    currency: string;
    ownerUserId?: string;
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
    transactions: WalletTxn[];
    invoices: Array<{ id: string; amount: number; status: string; createdAt: string }>;
    members?: AccountMember[];
    memberInvites?: Array<{
      id: string;
      email: string;
      role: 'EDITOR' | 'VIEWER' | 'OWNER';
      createdAt: string;
      expiresAt: string;
    }>;
  } | null;
  access: {
    status: string;
    role: 'OWNER' | 'EDITOR' | 'VIEWER';
    balance: number;
    currency: string;
    ownerUserId?: string;
  } | null;
  wallet?: {
    series: WalletSeriesPoint[];
    recentSpend: number;
    recentTopUp: number;
    transactionCount: number;
  };
};

const STATUS_BADGE: Record<string, { variant: 'primary' | 'neutral' | 'success' | 'danger'; className?: string }> = {
  APPROVED: { variant: 'success' },
  PENDING_REVIEW: { variant: 'primary', className: 'bg-amber-500/15 text-amber-500' },
  REJECTED: { variant: 'danger' },
  DRAFT: { variant: 'neutral' },
};

function money(amount: number, currency = 'USD') {
  return formatAdsMoney(amount, currency);
}

function txnLabel(txn: WalletTxn, t: (key: string) => string) {
  if (txn.type === 'SPEND') {
    if (txn.note?.includes('CLICK')) return t('adClick');
    if (txn.note?.includes('IMPRESSION')) return t('adImpression');
    return t('adSpend');
  }
  if (txn.type === 'TOP_UP') return t('walletTopUp');
  if (txn.type === 'REFUND') return t('refund');
  if (txn.type === 'ADJUSTMENT') return t('adjustment');
  return txn.type;
}

function txnTone(type: string) {
  if (type === 'SPEND') return 'text-red-500';
  if (type === 'TOP_UP' || type === 'REFUND') return 'text-emerald-500';
  return 'text-foreground';
}

function ModalShell({
  title,
  description,
  onClose,
  children,
  wide,
}: {
  title: string;
  description?: string;
  onClose: () => void;
  children: React.ReactNode;
  wide?: boolean;
}) {
  const tCommon = useTranslations('common');
  const [mounted, setMounted] = useState(false);
  useEffect(() => { setMounted(true); }, []);
  usePreventScroll({ isDisabled: !mounted });
  if (!mounted) return null;
  return createPortal(
    <div
      className="fixed inset-0 z-[100] flex items-start justify-center overflow-y-auto bg-black/60 p-4 pb-[max(1rem,env(safe-area-inset-bottom))] sm:items-center"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}>
      <div
        role="dialog"
        aria-modal="true"
        className={cn(
          'relative my-auto flex max-h-[calc(100dvh-2rem)] w-full flex-col overflow-hidden rounded-2xl border border-border/60 bg-card shadow-xl',
          wide ? 'max-w-2xl' : 'max-w-md',
        )}>
        <div className="flex shrink-0 items-start justify-between gap-3 border-b border-border/60 px-5 py-4">
          <div>
            <AmanahTypography as="h2" variant="title" className="text-lg font-semibold">
              {title}
            </AmanahTypography>
            {description ? (
              <AmanahTypography variant="caption" muted className="mt-0.5">
                {description}
              </AmanahTypography>
            ) : null}
          </div>
          <AmanahButton
            type="button"
            variant="ghost"
            size="small"
            onClick={onClose}
            aria-label={tCommon('close')}
            className="!min-h-0 !rounded-lg !p-1.5 !text-muted-foreground">
            <X className="h-5 w-5" />
          </AmanahButton>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto px-5 py-4">{children}</div>
      </div>
    </div>,
    document.body,
  );
}

export default function AdvertiserAccountPage() {
  const t = useTranslations('adsManager');
  const tPages = useTranslations('pages');
  const tCommon = useTranslations('common');
  const locale = useLocale();
  const { showToast } = useToast();
  const [data, setData] = useState<AccountPayload | null>(null);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [saving, setSaving] = useState(false);
  const [historyOpen, setHistoryOpen] = useState(false);
  const [historyLoading, setHistoryLoading] = useState(false);
  const [historyTxns, setHistoryTxns] = useState<WalletTxn[]>([]);
  const [historyFilter, setHistoryFilter] = useState<'ALL' | 'SPEND' | 'TOP_UP'>('ALL');
  const [topUpOpen, setTopUpOpen] = useState(false);
  const [insightsOpen, setInsightsOpen] = useState(false);
  const [businessOpen, setBusinessOpen] = useState(false);
  const [pastInvitesOpen, setPastInvitesOpen] = useState(false);
  const [topUpAmount, setTopUpAmount] = useState('100');
  const [toppingUp, setToppingUp] = useState(false);
  const [paymentProvider, setPaymentProvider] = useState<{
    provider: string;
    mock: boolean;
    selfServeEnabled: boolean;
  } | null>(null);
  const [inviteIdentifier, setInviteIdentifier] = useState('');
  const [inviteRole, setInviteRole] = useState<'EDITOR' | 'VIEWER'>('EDITOR');
  const [memberBusy, setMemberBusy] = useState(false);
  const [inviteLinkModal, setInviteLinkModal] = useState<{
    email: string;
    link: string;
    delivery: 'sent' | 'logged';
  } | null>(null);
  const [copiedInvite, setCopiedInvite] = useState(false);
  const [inviteHistory, setInviteHistory] = useState<Array<{
    id: string;
    email: string;
    role: 'EDITOR' | 'VIEWER' | 'OWNER';
    createdAt: string;
    expiresAt: string;
    acceptedAt: string | null;
    revokedAt: string | null;
  }> | null>(null);
  const [historyInvitesLoading, setHistoryInvitesLoading] = useState(false);
  const [form, setForm] = useState({
    businessName: '',
    website: '',
    country: '',
    category: '',
    contactEmail: '',
    contactPhone: '',
    currency: 'USD',
    businessRegistrationDoc: '',
    idType: 'national_id' as 'national_id' | 'passport' | 'drivers_license',
    idDocumentFront: '',
    idDocumentBack: '',
    taxIdNumber: '',
    taxRegistrationDoc: '',
    notes: '',
  });
  const [uploading, setUploading] = useState({
    businessRegistrationDoc: false,
    idDocumentFront: false,
    idDocumentBack: false,
    taxRegistrationDoc: false,
  });

  const load = useCallback(async () => {
    setError('');
    try {
      const [res, providerRes] = await Promise.all([
        fetch('/api/ads-manager/account'),
        fetch('/api/ads-manager/account/top-up'),
      ]);
      const text = await res.text();
      let json: AccountPayload & { error?: string } = { account: null, access: null };
      try {
        json = text ? JSON.parse(text) : json;
      } catch {
        setError(
          res.ok
            ? t('invalidServerResponse')
            : t('failedLoadAccountStatus', { status: res.status }),
        );
        return;
      }
      if (!res.ok) {
        setError(json.error || t('failedLoadAccountHttp', { status: res.status }));
        return;
      }
      setData(json);
      if (providerRes.ok) {
        const p = await providerRes.json();
        setPaymentProvider({
          provider: p.provider || 'MOCK',
          mock: Boolean(p.mock),
          selfServeEnabled: Boolean(p.selfServeEnabled),
        });
      }
      const a = json.account;
      if (a) {
        setForm((f) => ({
          ...f,
          businessName: a.businessName || '',
          website: a.website || '',
          country: a.country || '',
          category: a.category || '',
          contactEmail: a.contactEmail || '',
          contactPhone: a.contactPhone || '',
          currency: a.currency || 'USD',
        }));
      }
    } catch {
      setError(t('failedLoadAccount'));
    }
  }, [t]);

  useEffect(() => {
    void load();
  }, [load]);

  useEffect(() => {
    setCopiedInvite(false);
  }, [inviteLinkModal?.link]);

  async function copyInviteLink() {
    if (!inviteLinkModal?.link) return;
    try {
      await navigator.clipboard.writeText(inviteLinkModal.link);
      setCopiedInvite(true);
      showToast({ title: tCommon('copied'), message: t('inviteLinkCopied'), type: 'success' });
      window.setTimeout(() => setCopiedInvite(false), 2000);
    } catch {
      showToast({ title: t('copyFailed'), message: t('couldNotCopyInvite'), type: 'error' });
    }
  }

  async function openHistory() {
    setHistoryOpen(true);
    setHistoryLoading(true);
    try {
      const res = await fetch('/api/ads-manager/account?history=1');
      const json = await res.json();
      if (res.ok && json.account?.transactions) {
        setHistoryTxns(json.account.transactions);
      } else {
        setHistoryTxns(data?.account?.transactions || []);
      }
    } catch {
      setHistoryTxns(data?.account?.transactions || []);
    } finally {
      setHistoryLoading(false);
    }
  }

  async function addFunds() {
    const amount = Number(topUpAmount);
    if (!Number.isFinite(amount) || amount <= 0) {
      setError(t('enterValidTopUp'));
      return;
    }
    setToppingUp(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/top-up', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('topUpFailed'));
        return;
      }
      setSuccess(
        paymentProvider?.mock
          ? t('mockPaymentSucceeded', { amount: money(amount, currency) })
          : t('walletCredited', { amount: money(amount, currency) }),
      );
      setTopUpOpen(false);
      await load();
    } catch {
      setError(t('topUpFailedRetry'));
    } finally {
      setToppingUp(false);
    }
  }

  const KYC_FIELD_KIND: Record<
    'businessRegistrationDoc' | 'idDocumentFront' | 'idDocumentBack' | 'taxRegistrationDoc',
    string
  > = {
    businessRegistrationDoc: 'business_registration',
    idDocumentFront: 'id_front',
    idDocumentBack: 'id_back',
    taxRegistrationDoc: 'tax_registration',
  };

  async function uploadDoc(
    field: 'businessRegistrationDoc' | 'idDocumentFront' | 'idDocumentBack' | 'taxRegistrationDoc',
    file: File,
  ) {
    setUploading((u) => ({ ...u, [field]: true }));
    setError('');
    try {
      const body = new FormData();
      body.append('kind', KYC_FIELD_KIND[field]);
      body.append('file', file);
      const res = await fetch('/api/ads-manager/account/verification/upload', { method: 'POST', body });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('uploadFailed'));
        return;
      }
      setForm((f) => ({ ...f, [field]: json.url }));
    } catch {
      setError(t('uploadFailedRetry'));
    } finally {
      setUploading((u) => ({ ...u, [field]: false }));
    }
  }

  async function save(submitForReview: boolean) {
    setSaving(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          businessName: form.businessName,
          website: form.website || null,
          country: form.country || null,
          category: form.category || null,
          contactEmail: form.contactEmail || null,
          contactPhone: form.contactPhone || null,
          currency: form.currency,
          submitForReview,
          verification: submitForReview
            ? {
                businessRegistrationDoc: form.businessRegistrationDoc || null,
                idType: form.idType,
                idDocumentFront: form.idDocumentFront || null,
                idDocumentBack: form.idType === 'passport' ? null : form.idDocumentBack || null,
                taxIdNumber: form.taxIdNumber || null,
                taxRegistrationDoc: form.taxRegistrationDoc || null,
                notes: form.notes || null,
              }
            : undefined,
        }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('saveFailed'));
        return;
      }
      setData((d) => ({
        ...(d || { access: null }),
        account: json.account,
        wallet: d?.wallet,
      }));
      setSuccess(submitForReview ? t('submittedForReview') : t('changesSaved'));
      setBusinessOpen(false);
    } finally {
      setSaving(false);
    }
  }

  async function inviteMember() {
    if (!inviteIdentifier.trim()) {
      setError(t('enterEmailToInvite'));
      return;
    }
    setMemberBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ identifier: inviteIdentifier.trim(), role: inviteRole }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('inviteFailed'));
        if (json.pendingInvites) {
          setData((d) =>
            d?.account ? { ...d, account: { ...d.account, memberInvites: json.pendingInvites } } : d,
          );
        }
        return;
      }
      setData((d) =>
        d?.account
          ? {
              ...d,
              account: {
                ...d.account,
                members: json.members ?? d.account.members,
                memberInvites: json.pendingInvites ?? d.account.memberInvites,
              },
            }
          : d,
      );
      setInviteIdentifier('');
      setInviteLinkModal({
        email: json.invite?.email || '',
        link: json.inviteLink || '',
        delivery: json.delivery === 'logged' ? 'logged' : 'sent',
      });
    } catch {
      setError(t('inviteFailedRetry'));
    } finally {
      setMemberBusy(false);
    }
  }

  async function resendInvite(inviteId: string) {
    setMemberBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/members', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('resendFailed'));
        return;
      }
      setData((d) =>
        d?.account
          ? { ...d, account: { ...d.account, memberInvites: json.pendingInvites ?? d.account.memberInvites } }
          : d,
      );
      if (json.inviteLink) {
        setInviteLinkModal({
          email: json.invite?.email || '',
          link: json.inviteLink,
          delivery: json.delivery === 'logged' ? 'logged' : 'sent',
        });
      } else {
        setSuccess(t('inviteResent', { email: json.invite?.email }));
      }
    } catch {
      setError(t('resendFailed'));
    } finally {
      setMemberBusy(false);
    }
  }

  async function loadInviteHistory() {
    setHistoryInvitesLoading(true);
    try {
      const res = await fetch('/api/ads-manager/account/members?history=1');
      const json = await res.json();
      setInviteHistory(res.ok ? json.inviteHistory || [] : []);
      setPastInvitesOpen(true);
    } catch {
      setInviteHistory([]);
      setPastInvitesOpen(true);
    } finally {
      setHistoryInvitesLoading(false);
    }
  }

  async function revokeInvite(inviteId: string) {
    setMemberBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ inviteId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('failedRevokeInvite'));
        return;
      }
      setData((d) =>
        d?.account
          ? {
              ...d,
              account: {
                ...d.account,
                members: json.members ?? d.account.members,
                memberInvites: json.pendingInvites ?? [],
              },
            }
          : d,
      );
      setSuccess(t('inviteRevokedSuccess'));
    } catch {
      setError(t('failedRevokeInviteRetry'));
    } finally {
      setMemberBusy(false);
    }
  }

  async function changeMemberRole(userId: string, role: 'OWNER' | 'EDITOR' | 'VIEWER') {
    setMemberBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/members', {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId, role }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('failedUpdateRole'));
        return;
      }
      setData((d) =>
        d?.account ? { ...d, account: { ...d.account, members: json.members } } : d,
      );
      setSuccess(t('memberRoleUpdated'));
    } catch {
      setError(t('failedUpdateRoleRetry'));
    } finally {
      setMemberBusy(false);
    }
  }

  async function removeMember(userId: string) {
    if (!window.confirm(t('removeMemberConfirm'))) return;
    setMemberBusy(true);
    setError('');
    setSuccess('');
    try {
      const res = await fetch('/api/ads-manager/account/members', {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ userId }),
      });
      const json = await res.json();
      if (!res.ok) {
        setError(json.error || t('failedRemoveMember'));
        return;
      }
      setData((d) =>
        d?.account ? { ...d, account: { ...d.account, members: json.members } } : d,
      );
      setSuccess(t('memberRemoved'));
    } catch {
      setError(t('failedRemoveMemberRetry'));
    } finally {
      setMemberBusy(false);
    }
  }

  const status = data?.account?.status || '…';
  const approved = status === 'APPROVED';
  const accountCreated = Boolean(data?.account?.profileCreatedAt);
  const currency = data?.account?.currency || 'USD';
  const series = data?.wallet?.series || [];
  const myRole = data?.access?.role || 'VIEWER';
  const canManageTeam = myRole === 'OWNER';
  const canEditProfile = myRole === 'OWNER' || myRole === 'EDITOR';
  const canTopUp = myRole === 'OWNER' && approved;
  const ownerUserId = data?.access?.ownerUserId || data?.account?.ownerUserId;
  const members = data?.account?.members || [];
  const pendingInvites = data?.account?.memberInvites || [];
  const canSubmitForReview =
    form.businessName.trim().length >= 2 &&
    Boolean(form.businessRegistrationDoc) &&
    Boolean(form.idDocumentFront) &&
    (form.idType === 'passport' || Boolean(form.idDocumentBack));
  const currencyLocked = Math.abs(data?.account?.balance ?? 0) > 0.0001;
  const currencyLabel = currencyOptionLabel(currency, locale);
  const categorySelectValue = form.category;
  const categoryIsLegacyCustom =
    Boolean(form.category) && !KNOWN_ADVERTISER_BUSINESS_CATEGORIES.has(form.category);
  const categoryDisplay = form.category
    ? translateAdvertiserCategory(tPages, form.category)
    : null;

  const filteredHistory = useMemo(() => {
    if (historyFilter === 'ALL') return historyTxns;
    return historyTxns.filter((t) => t.type === historyFilter);
  }, [historyFilter, historyTxns]);

  const historyTotals = useMemo(() => {
    let spend = 0;
    let topUp = 0;
    for (const t of historyTxns) {
      if (t.type === 'SPEND') spend += t.amount;
      if (t.type === 'TOP_UP') topUp += t.amount;
    }
    return { spend, topUp };
  }, [historyTxns]);

  return (
    <div className="w-full space-y-6 px-4 py-8 sm:px-6 lg:px-8">
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <p className="text-sm text-muted-foreground">
            <Link href="/ads-manager" className="hover:text-foreground hover:underline">
              {t('title')}
            </Link>{' '}
            / {t('account')}
          </p>
          <h1 className="mt-1 text-2xl font-bold tracking-tight text-foreground">
            {t('advertiserAccount')}
          </h1>
          <p className="mt-1 max-w-xl text-sm text-muted-foreground">
            {t('accountSubtitle')}
          </p>
        </div>
        <div className="flex flex-col items-end gap-1.5">
          <AmanahBadge
            variant={(STATUS_BADGE[status] || STATUS_BADGE.DRAFT).variant}
            className={cn('uppercase tracking-wide', (STATUS_BADGE[status] || STATUS_BADGE.DRAFT).className)}>
            {status === 'APPROVED'
              ? t('statusApproved')
              : status === 'PENDING_REVIEW'
                ? t('statusPendingReview')
                : status === 'REJECTED'
                  ? t('statusRejected')
                  : status === 'DRAFT'
                    ? t('statusDraft')
                    : status}
          </AmanahBadge>
          <span className="text-[11px] font-medium text-muted-foreground">
            {t('yourRole', {
              role:
                myRole === 'OWNER'
                  ? t('roleOwner')
                  : myRole === 'EDITOR'
                    ? t('roleEditor')
                    : t('roleViewer'),
            })}
          </span>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border border-red-300 bg-red-50 px-4 py-3 text-sm font-medium text-red-700 dark:border-red-900/50 dark:bg-red-950/30 dark:text-red-300">
          {error}
        </div>
      )}
      {success && (
        <div className="rounded-2xl border border-emerald-500/30 bg-emerald-500/10 px-4 py-3 text-sm text-emerald-600 dark:text-emerald-400">
          {success}
        </div>
      )}
      {data?.account?.rejectionReason && (
        <div className="rounded-2xl border border-amber-500/30 bg-amber-500/10 px-4 py-3 text-sm text-amber-700 dark:text-amber-300">
          {data.account.rejectionReason}
        </div>
      )}

      {/* Wallet */}
      <section className="rounded-2xl border border-border/60 bg-card/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Wallet className="h-5 w-5 text-primary" />
            </div>
            <div>
              <AmanahTypography variant="label" className="uppercase tracking-wide text-muted-foreground">
                {t('prepaidWalletLabel')}
              </AmanahTypography>
              <p className="mt-1 text-3xl font-bold tracking-tight text-foreground">
                {data?.account ? money(data.account.balance, currency) : '—'}
              </p>
              <p className="mt-1 text-xs text-muted-foreground">
                {t('deliveryStopsAt', {
                  amount: money(0, currency),
                  currency,
                })}
              </p>
            </div>
          </div>
          <div className="flex flex-wrap gap-2">
            {canTopUp && paymentProvider?.selfServeEnabled && (
              <AmanahButton variant="primary" onClick={() => setTopUpOpen(true)} leadingIcon={<CreditCard className="h-4 w-4" />}>
                {t('addFunds')}
              </AmanahButton>
            )}
            <AmanahButton variant="outline" onClick={() => setInsightsOpen(true)} leadingIcon={<LineChart className="h-4 w-4" />}>
              {t('insights')}
            </AmanahButton>
            <AmanahButton variant="outline" onClick={() => void openHistory()}>
              {t('activity')}
            </AmanahButton>
          </div>
        </div>
      </section>

      {/* Team */}
      <section className="space-y-4 rounded-2xl border border-border/60 bg-card/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div className="flex items-start gap-3">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-primary/10">
              <Users className="h-5 w-5 text-primary" />
            </div>
            <div>
              <h2 className="text-base font-semibold text-foreground">{t('members')}</h2>
              <p className="mt-0.5 text-sm text-muted-foreground">
                {t('teamDescription')}
              </p>
            </div>
          </div>
          {canManageTeam && (
            <AmanahButton
              type="button"
              variant="ghost"
              size="small"
              disabled={historyInvitesLoading}
              onClick={() => void loadInviteHistory()}
              className="!min-h-0 !px-0 !py-0 text-xs font-semibold text-primary hover:underline">
              {historyInvitesLoading ? tCommon('loading') : t('pastInvites')}
            </AmanahButton>
          )}
        </div>

        <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-border/60">
          {members.length === 0 ? (
            <li className="px-4 py-3 text-sm text-muted-foreground">{t('noMembersLoaded')}</li>
          ) : (
            members.map((m) => {
              const isAccountOwner = m.userId === ownerUserId;
              const label = m.user.name || m.user.username || m.user.email || t('userFallback');
              return (
                <li
                  key={m.id}
                  className="flex items-center justify-between gap-3 bg-background/30 px-4 py-3">
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-semibold text-foreground">{label}</p>
                    <p className="truncate text-xs text-muted-foreground">
                      {m.user.username ? `@${m.user.username}` : ''}
                      {m.user.username && m.user.email ? ' · ' : ''}
                      {m.user.email || ''}
                      {isAccountOwner ? ` · ${t('accountOwner')}` : ''}
                    </p>
                  </div>
                  <div className="flex shrink-0 items-center gap-2">
                    {canManageTeam && !isAccountOwner ? (
                      <div className="w-[6.75rem] shrink-0">
                        <AmanahSelect
                          className="!min-h-9 py-1.5 pe-8 text-xs"
                          value={m.role}
                          disabled={memberBusy}
                          onChange={(e) =>
                            void changeMemberRole(
                              m.userId,
                              e.target.value as 'OWNER' | 'EDITOR' | 'VIEWER',
                            )
                          }>
                          <option value="OWNER">{t('roleOwner')}</option>
                          <option value="EDITOR">{t('roleEditor')}</option>
                          <option value="VIEWER">{t('roleViewer')}</option>
                        </AmanahSelect>
                      </div>
                    ) : (
                      <AmanahBadge variant="neutral" className="uppercase tracking-wide">
                        {m.role}
                      </AmanahBadge>
                    )}
                    {canManageTeam && !isAccountOwner && (
                      <AmanahButton
                        variant="outline"
                        disabled={memberBusy}
                        onClick={() => void removeMember(m.userId)}
                        className="!min-h-9 shrink-0 border-red-700 bg-destructive px-3 text-xs leading-5 text-red-700 hover:bg-destructive/80 active:bg-destructive/80 dark:border-destructive-foreground dark:text-destructive-foreground">
                        {t('remove')}
                      </AmanahButton>
                    )}
                  </div>
                </li>
              );
            })
          )}
        </ul>

        {pendingInvites.length > 0 && (
          <div>
            <p className="mb-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('pendingInvites')}
            </p>
            <ul className="divide-y divide-border/50 overflow-hidden rounded-xl border border-dashed border-border/60">
              {pendingInvites.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 px-4 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">{inv.email}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {inv.role} · {t('expiresOn', { date: new Date(inv.expiresAt).toLocaleDateString() })}
                    </p>
                  </div>
                  {canManageTeam && (
                    <div className="flex items-center gap-3">
                      <AmanahButton
                        type="button"
                        variant="ghost"
                        size="small"
                        disabled={memberBusy}
                        onClick={() => void resendInvite(inv.id)}
                        className="!min-h-0 !px-0 !py-0 text-xs font-semibold text-primary hover:underline">
                        {t('resend')}
                      </AmanahButton>
                      <AmanahButton
                        type="button"
                        variant="ghost"
                        size="small"
                        disabled={memberBusy}
                        onClick={() => void revokeInvite(inv.id)}
                        className="!min-h-0 !px-0 !py-0 text-xs font-semibold text-destructive-foreground hover:underline">
                        {t('revoke')}
                      </AmanahButton>
                    </div>
                  )}
                </li>
              ))}
            </ul>
          </div>
        )}

        {canManageTeam ? (
          !accountCreated ? (
            <div className="rounded-xl border border-dashed border-border/60 bg-background/30 p-3 text-sm text-muted-foreground">
              {t('createAccountBeforeInvite')}{' '}
              <AmanahButton
                type="button"
                variant="ghost"
                size="small"
                onClick={() => setBusinessOpen(true)}
                className="!inline !min-h-0 !px-0 !py-0 !align-baseline text-sm font-semibold text-primary hover:underline">
                {t('createAdvertiserAccount')}
              </AmanahButton>
            </div>
          ) : (
            <div className="flex flex-col gap-3 rounded-xl border border-dashed border-border/60 bg-background/30 p-3 sm:flex-row sm:flex-wrap sm:items-end">
              <div className="min-w-0 flex-1 sm:min-w-[200px]">
                <AmanahInput
                  label={t('inviteByEmail')}
                  value={inviteIdentifier}
                  onChange={(e) => setInviteIdentifier(e.target.value)}
                  placeholder={t('inviteEmailPlaceholder')}
                  disabled={memberBusy}
                />
              </div>
              <div className="w-full shrink-0 sm:w-[8.5rem]">
                <AmanahSelect
                  label={t('role')}
                  value={inviteRole}
                  onChange={(e) => setInviteRole(e.target.value as 'EDITOR' | 'VIEWER')}
                  disabled={memberBusy}>
                  <option value="EDITOR">{t('roleEditor')}</option>
                  <option value="VIEWER">{t('roleViewer')}</option>
                </AmanahSelect>
              </div>
              <div className="w-full shrink-0 sm:w-[8.5rem] sm:pt-5">
                <AmanahButton
                  variant="primary"
                  className="!min-h-12 w-full text-sm leading-5"
                  disabled={memberBusy || !inviteIdentifier.trim()}
                  loading={memberBusy}
                  onClick={() => void inviteMember()}>
                  {t('invite')}
                </AmanahButton>
              </div>
            </div>
          )
        ) : (
          <p className="text-xs text-muted-foreground">
            {t('onlyOwnerCanManageTeam')}
          </p>
        )}
      </section>

      {/* Business summary */}
      <section className="rounded-2xl border border-border/60 bg-card/40 p-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <p className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {t('businessProfile')}
            </p>
            {accountCreated ? (
              <>
                <p className="mt-1 text-lg font-semibold text-foreground">
                  {data?.account?.businessName || '—'}
                </p>
                <p className="mt-1 text-sm text-muted-foreground">
                  {[
                    data?.account?.country,
                    currencyLabel,
                    data?.account?.category
                      ? translateAdvertiserCategory(tPages, data.account.category)
                      : null,
                  ]
                    .filter(Boolean)
                    .join(' · ') || t('addBusinessDetails')}
                </p>
              </>
            ) : (
              <p className="mt-1 text-sm text-muted-foreground">
                {t('createAccountPrompt')}
              </p>
            )}
          </div>
          <div className="flex flex-wrap gap-2">
            {canEditProfile && (
              <AmanahButton
                variant={accountCreated ? 'outline' : 'primary'}
                onClick={() => setBusinessOpen(true)}
                leadingIcon={<Pencil className="h-4 w-4" />}>
                {accountCreated ? t('editDetails') : t('createAdvertiserAccount')}
              </AmanahButton>
            )}
            {approved && (
              <Link href="/ads-manager/pixel">
                <AmanahButton variant="primary">{t('conversionPixel')}</AmanahButton>
              </Link>
            )}
          </div>
        </div>
        {!canEditProfile && (
          <p className="mt-3 text-sm text-muted-foreground">{t('viewerReadOnly')}</p>
        )}
      </section>

      {/* Add funds modal */}
      {topUpOpen && (
        <ModalShell
          title={paymentProvider?.mock ? t('addFundsMock') : t('addFunds')}
          description={
            paymentProvider?.mock
              ? t('addFundsMockDesc', { provider: paymentProvider.provider })
              : t('topUpWalletDesc')
          }
          onClose={() => setTopUpOpen(false)}>
          <AmanahInput
            label={t('amountWithCurrency', { currency })}
            type="number"
            min={1}
            step={1}
            value={topUpAmount}
            onChange={(e) => setTopUpAmount(e.target.value)}
            disabled={toppingUp}
          />
          <div className="mt-3 flex flex-wrap gap-1.5">
            {['50', '100', '500', '1000'].map((preset) => (
              <AmanahChip key={preset} disabled={toppingUp} onClick={() => setTopUpAmount(preset)}>
                {preset}
              </AmanahChip>
            ))}
          </div>
          <div className="mt-5 flex justify-end gap-2">
            <AmanahButton variant="outline" onClick={() => setTopUpOpen(false)}>
              {tCommon('cancel')}
            </AmanahButton>
            <AmanahButton variant="primary" disabled={toppingUp} loading={toppingUp} onClick={() => void addFunds()}>
              {t('addToWallet')}
            </AmanahButton>
          </div>
        </ModalShell>
      )}

      {/* Insights modal */}
      {insightsOpen && (
        <ModalShell
          title={t('walletInsights')}
          description={t('walletInsightsDesc')}
          onClose={() => setInsightsOpen(false)}
          wide>
          <div className="mb-4 grid gap-3 sm:grid-cols-2">
            <AmanahBusinessStatCard
              className="p-3"
              label={t('listedSpend')}
              value={<span className="text-red-500">{money(data?.wallet?.recentSpend ?? 0, currency)}</span>}
            />
            <AmanahBusinessStatCard
              className="p-3"
              label={t('listedTopUps')}
              value={<span className="text-emerald-500">{money(data?.wallet?.recentTopUp ?? 0, currency)}</span>}
            />
          </div>
          <div className="h-56 w-full">
            {series.some((p) => p.spend > 0 || p.topUp > 0) ? (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={series} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="walletSpend" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#ef4444" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#ef4444" stopOpacity={0} />
                    </linearGradient>
                    <linearGradient id="walletTopUp" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#10b981" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="#10b981" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} width={40} />
                  <Tooltip
                    formatter={(value, name) => [
                      money(Number(value) || 0, currency),
                      name === 'spend' ? t('filterSpend') : t('filterTopUps'),
                    ]}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="spend"
                    name={t('filterSpend')}
                    stroke="#ef4444"
                    fill="url(#walletSpend)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="topUp"
                    name={t('filterTopUps')}
                    stroke="#10b981"
                    fill="url(#walletTopUp)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex h-full items-center justify-center rounded-xl border border-dashed border-border/60 text-sm text-muted-foreground">
                {t('noWalletMovement')}
              </div>
            )}
          </div>
        </ModalShell>
      )}

      {/* Business / KYC modal */}
      {businessOpen && (
        <ModalShell
          title={accountCreated ? t('businessDetails') : t('createAdvertiserAccount')}
          description={t('businessDetailsDesc')}
          onClose={() => setBusinessOpen(false)}
          wide>
          <div className="space-y-4">
            <AmanahSelect
              label={t('walletCurrency')}
              value={form.currency}
              onChange={(e) => setForm((f) => ({ ...f, currency: e.target.value }))}
              disabled={saving || !canManageTeam || currencyLocked}
              description={
                currencyLocked ? t('accountCurrencyLockedHint') : t('accountCurrencyHint')
              }>
              {ALL_CURRENCY_OPTIONS.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {currencyOptionLabel(opt.value, locale)}
                </option>
              ))}
            </AmanahSelect>

            {(
              [
                ['businessName', 'businessName'],
                ['website', 'website'],
                ['country', 'country'],
              ] as const
            ).map(([key, labelKey]) => (
              <AmanahInput
                key={key}
                label={t(labelKey)}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                disabled={saving || !canEditProfile}
              />
            ))}

            <AmanahSelect
              label={t('category')}
              value={categorySelectValue}
              onChange={(e) => setForm((f) => ({ ...f, category: e.target.value }))}
              disabled={saving || !canEditProfile}>
              <option value="">{tPages('selectCategory')}</option>
              {categoryIsLegacyCustom && (
                <option value={form.category}>{categoryDisplay}</option>
              )}
              {ADVERTISER_BUSINESS_CATEGORIES.map((opt) => (
                <option key={opt.value} value={opt.value}>
                  {tPages(opt.labelKey)}
                </option>
              ))}
            </AmanahSelect>

            {(
              [
                ['contactEmail', 'contactEmail'],
                ['contactPhone', 'contactPhone'],
              ] as const
            ).map(([key, labelKey]) => (
              <AmanahInput
                key={key}
                label={t(labelKey)}
                value={form[key]}
                onChange={(e) => setForm((f) => ({ ...f, [key]: e.target.value }))}
                disabled={saving || !canEditProfile}
              />
            ))}

            {!approved && canManageTeam && (
              <div className="space-y-4 rounded-xl border border-dashed border-border/60 p-4">
                <p className="text-sm font-semibold text-foreground">{t('kycManualReview')}</p>

                <div className="space-y-2 border-b border-border/50 pb-4">
                  <p className="text-sm font-medium text-foreground">
                    {t('businessRegistrationCertificate')}
                  </p>
                  <DocUploadField
                    accept="image/jpeg,image/png,image/webp,application/pdf"
                    value={form.businessRegistrationDoc}
                    uploading={uploading.businessRegistrationDoc}
                    disabled={saving}
                    onChange={(file) => void uploadDoc('businessRegistrationDoc', file)}
                  />
                </div>

                <div className="space-y-2 border-b border-border/50 pb-4">
                  <p className="text-sm font-medium text-foreground">{t('nationalIdPassport')}</p>
                  <AmanahSelect
                    label={t('idType')}
                    value={form.idType}
                    onChange={(e) =>
                      setForm((f) => ({ ...f, idType: e.target.value as typeof f.idType }))
                    }>
                    <option value="national_id">{t('nationalId')}</option>
                    <option value="passport">{t('passport')}</option>
                    <option value="drivers_license">{t('driversLicense')}</option>
                  </AmanahSelect>
                  <div>
                    <p className="mb-1 text-sm font-medium">
                      {form.idType === 'passport' ? t('idDocumentPhotoPage') : t('idDocumentFront')}
                    </p>
                    <DocUploadField
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      value={form.idDocumentFront}
                      uploading={uploading.idDocumentFront}
                      disabled={saving}
                      onChange={(file) => void uploadDoc('idDocumentFront', file)}
                    />
                  </div>
                  {form.idType !== 'passport' && (
                    <div>
                      <p className="mb-1 text-sm font-medium">{t('idDocumentBack')}</p>
                      <DocUploadField
                        accept="image/jpeg,image/png,image/webp,application/pdf"
                        value={form.idDocumentBack}
                        uploading={uploading.idDocumentBack}
                        disabled={saving}
                        onChange={(file) => void uploadDoc('idDocumentBack', file)}
                      />
                    </div>
                  )}
                </div>

                <div className="space-y-2 border-b border-border/50 pb-4">
                  <p className="text-sm font-medium text-foreground">{t('taxIdVat')}</p>
                  <AmanahInput
                    label={t('taxIdNumber')}
                    value={form.taxIdNumber}
                    onChange={(e) => setForm((f) => ({ ...f, taxIdNumber: e.target.value }))}
                    placeholder={t('taxIdPlaceholder')}
                  />
                  <div>
                    <p className="mb-1 text-sm font-medium">{t('taxRegistrationDocOptional')}</p>
                    <DocUploadField
                      accept="image/jpeg,image/png,image/webp,application/pdf"
                      value={form.taxRegistrationDoc}
                      uploading={uploading.taxRegistrationDoc}
                      disabled={saving}
                      onChange={(file) => void uploadDoc('taxRegistrationDoc', file)}
                    />
                  </div>
                </div>

                <AmanahTextarea
                  label={t('notes')}
                  rows={3}
                  value={form.notes}
                  onChange={(e) => setForm((f) => ({ ...f, notes: e.target.value }))}
                />
              </div>
            )}

            <div className="flex flex-wrap justify-end gap-2 pt-2">
              <AmanahButton variant="outline" onClick={() => setBusinessOpen(false)}>
                {tCommon('cancel')}
              </AmanahButton>
              {canEditProfile && (
                <AmanahButton
                  variant="outline"
                  disabled={saving || !form.businessName.trim()}
                  loading={saving}
                  onClick={() => void save(false)}>
                  {accountCreated ? t('saveChanges') : t('createAccount')}
                </AmanahButton>
              )}
              {canManageTeam && !approved && status !== 'PENDING_REVIEW' && (
                <AmanahButton
                  className="w-full sm:w-auto"
                  variant="primary"
                  disabled={saving || !canSubmitForReview}
                  title={canSubmitForReview ? undefined : t('submitRequirementsHint')}
                  onClick={() => void save(true)}>
                  {t('submitForApproval')}
                </AmanahButton>
              )}
            </div>
          </div>
        </ModalShell>
      )}

      {/* Past invites modal */}
      {pastInvitesOpen && (
        <ModalShell
          title={t('pastInvites')}
          description={t('pastInvitesDesc')}
          onClose={() => setPastInvitesOpen(false)}
          wide>
          {!inviteHistory || inviteHistory.length === 0 ? (
            <p className="py-6 text-center text-sm text-muted-foreground">{t('noPastInvites')}</p>
          ) : (
            <ul className="divide-y divide-border/50">
              {inviteHistory.map((inv) => (
                <li
                  key={inv.id}
                  className="flex flex-wrap items-center justify-between gap-2 py-2.5">
                  <div>
                    <p className="text-sm font-medium text-foreground">{inv.email}</p>
                    <p className="text-[11px] text-muted-foreground">
                      {inv.role} · {new Date(inv.createdAt).toLocaleDateString()}
                    </p>
                  </div>
                  <AmanahBadge variant="neutral" className="uppercase tracking-wide">
                    {inv.acceptedAt
                      ? t('inviteStatusAccepted')
                      : inv.revokedAt
                        ? t('inviteStatusRevoked')
                        : t('inviteStatusExpired')}
                  </AmanahBadge>
                </li>
              ))}
            </ul>
          )}
        </ModalShell>
      )}

      {/* Wallet activity modal */}
      {historyOpen && (
        <ModalShell
          title={t('walletActivity')}
          description={t('walletActivityDesc')}
          onClose={() => setHistoryOpen(false)}
          wide>
          <div className="mb-3 flex flex-wrap gap-2">
            {(
              [
                ['ALL', 'filterAll'],
                ['SPEND', 'filterSpend'],
                ['TOP_UP', 'filterTopUps'],
              ] as const
            ).map(([id, labelKey]) => (
              <AmanahChip key={id} selected={historyFilter === id} onClick={() => setHistoryFilter(id)}>
                {t(labelKey)}
              </AmanahChip>
            ))}
          </div>
          <div className="mb-3 flex flex-wrap gap-4 text-xs text-muted-foreground">
            <span>
              {t('filterSpend')}:{' '}
              <strong className="text-red-500">{money(historyTotals.spend, currency)}</strong>
            </span>
            <span>
              {t('filterTopUps')}:{' '}
              <strong className="text-emerald-500">{money(historyTotals.topUp, currency)}</strong>
            </span>
            <span>
              {t('balance')}:{' '}
              <strong className="text-foreground">
                {data?.account ? money(data.account.balance, currency) : '—'}
              </strong>
            </span>
          </div>
          {historyLoading ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('loadingActivity')}</p>
          ) : filteredHistory.length === 0 ? (
            <p className="py-8 text-center text-sm text-muted-foreground">{t('noMatchingActivity')}</p>
          ) : (
            <ul className="divide-y divide-border/50">
              {filteredHistory.map((txn) => (
                <li key={txn.id} className="flex items-start justify-between gap-3 py-3 text-sm">
                  <div className="min-w-0">
                    <p className="font-medium text-foreground">{txnLabel(txn, t)}</p>
                    <p className="mt-0.5 break-words text-xs text-muted-foreground">
                      {txn.note || '—'}
                    </p>
                    <p className="mt-1 text-[11px] text-muted-foreground">
                      {new Date(txn.createdAt).toLocaleString()} · {txn.status}
                      {txn.provider ? ` · ${txn.provider}` : ''}
                    </p>
                  </div>
                  <span className={`shrink-0 font-semibold ${txnTone(txn.type)}`}>
                    {txn.type === 'SPEND' ? '−' : '+'}
                    {money(txn.amount, currency)}
                  </span>
                </li>
              ))}
            </ul>
          )}
        </ModalShell>
      )}

      {/* Invite link modal */}
      {inviteLinkModal && (
        <ModalShell
          title={t('inviteLink')}
          onClose={() => setInviteLinkModal(null)}>
          <p className="text-sm text-muted-foreground">
            {inviteLinkModal.delivery === 'sent'
              ? t('inviteSentShare', { email: inviteLinkModal.email })
              : t('inviteNoEmailShare', { email: inviteLinkModal.email })}
          </p>
          <div className="mt-4 flex items-center gap-2 rounded-xl border border-border/60 bg-background/60 px-3 py-2">
            <code className="min-w-0 flex-1 truncate text-xs text-foreground">
              {inviteLinkModal.link}
            </code>
            <AmanahButton
              variant="primary"
              size="small"
              onClick={() => void copyInviteLink()}
              className={cn('shrink-0', copiedInvite && 'bg-emerald-600 hover:bg-emerald-500')}
              leadingIcon={copiedInvite ? <Check className="h-3.5 w-3.5" /> : <Copy className="h-3.5 w-3.5" />}>
              {copiedInvite ? tCommon('copied') : t('copy')}
            </AmanahButton>
          </div>
          {copiedInvite && (
            <p className="mt-2 text-xs font-medium text-emerald-600 dark:text-emerald-400">
              {t('inviteLinkCopied')}
            </p>
          )}
          <div className="mt-4 flex justify-end">
            <AmanahButton variant="outline" onClick={() => setInviteLinkModal(null)}>
              {tCommon('done')}
            </AmanahButton>
          </div>
        </ModalShell>
      )}
    </div>
  );
}

function DocUploadField({
  value,
  uploading,
  disabled,
  accept,
  onChange,
}: {
  value: string;
  uploading: boolean;
  disabled: boolean;
  accept: string;
  onChange: (file: File) => void;
}) {
  const t = useTranslations('adsManager');
  const inputRef = useRef<HTMLInputElement>(null);
  const busy = disabled || uploading;

  return (
    <div className="flex flex-wrap items-center gap-2">
      <input
        ref={inputRef}
        type="file"
        accept={accept}
        disabled={busy}
        className="sr-only"
        onChange={(e) => {
          const file = e.target.files?.[0];
          if (file) onChange(file);
          e.target.value = '';
        }}
      />
      <AmanahButton
        type="button"
        variant="outline"
        size="small"
        disabled={busy}
        onClick={() => inputRef.current?.click()}>
        {value ? t('replaceFile') : t('chooseFile')}
      </AmanahButton>
      {uploading ? (
        <span className="text-xs text-muted-foreground">{t('uploading')}</span>
      ) : value ? (
        <a
          href={value}
          target="_blank"
          rel="noreferrer"
          className="text-xs font-semibold text-primary underline">
          {t('uploadedView')}
        </a>
      ) : (
        <span className="text-xs text-muted-foreground">{t('noFileSelected')}</span>
      )}
    </div>
  );
}
