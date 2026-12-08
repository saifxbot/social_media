'use client';

import { ReactNode, useEffect, useState } from 'react';
import Link from 'next/link';
import { AlertTriangle, CreditCard, Wallet } from 'lucide-react';
import { CAMPAIGN_OBJECTIVE_OPTIONS, GENDER_OPTIONS, CampaignFormValues } from '@/components/ads-manager/campaignForm';
import { currencySymbol, formatPrice } from '@/lib/formatPrice';
import { cn } from '@/lib/cn';
import { useTranslations } from 'next-intl';
import { AmanahBadge, AmanahCard, AmanahTypography } from '@/components/shared/amanah';

function ReviewRow({ label, value }: { label: string; value: ReactNode }) {
  return (
    <div className="flex items-start justify-between gap-4 border-b border-border/40 py-2.5 last:border-0">
      <AmanahTypography variant="label" muted className="uppercase tracking-wide">
        {label}
      </AmanahTypography>
      <AmanahTypography variant="body" className="text-right">
        {value}
      </AmanahTypography>
    </div>
  );
}

type BillingState = {
  balance: number;
  currency: string;
  status: string;
  provider: string;
  mock: boolean;
  selfServeEnabled: boolean;
};

export function ReviewStep({ values }: { values: CampaignFormValues }) {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const objective = CAMPAIGN_OBJECTIVE_OPTIONS.find((o) => o.value === values.objective);
  const isVideo = values.creativeType === 'VIDEO_AD';
  const [billing, setBilling] = useState<BillingState | null>(null);
  const [billingError, setBillingError] = useState('');

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      try {
        const [accountRes, providerRes] = await Promise.all([
          fetch('/api/ads-manager/account'),
          fetch('/api/ads-manager/account/top-up'),
        ]);
        const accountJson = await accountRes.json();
        const providerJson = await providerRes.json();
        if (cancelled) return;
        if (!accountRes.ok) {
          setBillingError(accountJson.error || t('couldNotLoadWallet'));
          return;
        }
        setBilling({
          balance: accountJson.account?.balance ?? 0,
          currency: accountJson.account?.currency ?? values.currency,
          status: accountJson.account?.status ?? 'DRAFT',
          provider: providerJson.provider ?? 'MOCK',
          mock: Boolean(providerJson.mock),
          selfServeEnabled: Boolean(providerJson.selfServeEnabled),
        });
      } catch {
        if (!cancelled) setBillingError(t('couldNotLoadBilling'));
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [values.currency, t]);

  const walletOk = billing != null && billing.status === 'APPROVED' && billing.balance > 0;

  const genderLabel =
    values.genders.length === 0
      ? tCommon('all')
      : values.genders
          .map((g) => {
            const opt = GENDER_OPTIONS.find((o) => o.value === g);
            return opt ? t(opt.labelKey) : g;
          })
          .join(', ');

  return (
    <div className="space-y-5">
      <AmanahCard variant="outlined" className="border-border/60 bg-muted/20 p-4">
        <AmanahTypography variant="label" className="mb-1 font-semibold">
          {t('reviewCampaign')}
        </AmanahTypography>
        <ReviewRow label={tCommon('name')} value={values.name || '—'} />
        <ReviewRow
          label={t('stepObjective')}
          value={objective ? t(objective.labelKey) : values.objective}
        />
      </AmanahCard>

      <AmanahCard variant="outlined" className="border-border/60 bg-muted/20 p-4">
        <AmanahTypography variant="label" className="mb-1 font-semibold">
          {t('reviewAdSet')}
        </AmanahTypography>
        <ReviewRow label={tCommon('name')} value={values.adSetName || '—'} />
        <ReviewRow
          label={t('dailyBudget')}
          value={
            values.dailyBudget
              ? formatPrice(values.dailyBudget, values.currency)
              : `${currencySymbol(values.currency)}0`
          }
        />
        <ReviewRow
          label={t('lifetimeBudget')}
          value={
            values.lifetimeBudget > 0
              ? formatPrice(values.lifetimeBudget, values.currency)
              : t('noLimit')
          }
        />
        <ReviewRow
          label={t('schedule')}
          value={
            values.endDate
              ? `${values.startDate} — ${values.endDate}`
              : `${values.startDate} — ${t('scheduleOngoing')}`
          }
        />
        <ReviewRow label={t('age')} value={`${values.ageMin} – ${values.ageMax}`} />
        <ReviewRow label={t('gender')} value={genderLabel} />
        <ReviewRow
          label={t('locations')}
          value={values.locations.length === 0 ? t('everywhere') : values.locations.join(', ')}
        />
        <ReviewRow
          label={t('interests')}
          value={values.interests.length === 0 ? '—' : values.interests.join(', ')}
        />
      </AmanahCard>

      <AmanahCard variant="outlined" className="border-border/60 bg-muted/20 p-4">
        <AmanahTypography variant="label" className="mb-3 font-semibold">
          {t('reviewAd')}
        </AmanahTypography>
        <div className="flex gap-4">
          {values.mediaUrl ? (
            isVideo ? (
              <video src={values.mediaUrl} className="h-24 w-36 shrink-0 rounded-xl bg-black object-cover">
                <track kind="captions" />
              </video>
            ) : (
              // eslint-disable-next-line @next/next/no-img-element
              <img src={values.mediaUrl} alt="" className="h-24 w-36 shrink-0 rounded-xl object-cover" />
            )
          ) : (
            <div className="flex h-24 w-36 shrink-0 items-center justify-center rounded-xl bg-muted">
              <AmanahTypography variant="caption" muted>
                {t('noMedia')}
              </AmanahTypography>
            </div>
          )}
          <div className="min-w-0 flex-1">
            <AmanahTypography variant="body" className="truncate font-semibold">
              {values.headline || t('yourHeadline')}
            </AmanahTypography>
            <AmanahTypography variant="caption" muted className="mt-1 line-clamp-2">
              {values.description || t('yourDescription')}
            </AmanahTypography>
            <AmanahBadge variant="primary" className="mt-2">
              {values.ctaText || t('yourCta')}
            </AmanahBadge>
          </div>
        </div>
      </AmanahCard>

      <AmanahCard
        variant="outlined"
        className={cn(
          'p-4',
          walletOk ? 'border-emerald-500/30 bg-emerald-500/10' : 'border-amber-500/30 bg-amber-500/10',
        )}>
        <div className="mb-2 flex items-center gap-2">
          <CreditCard className="h-4 w-4 text-foreground" />
          <AmanahTypography variant="label" className="font-semibold">
            {t('reviewBilling')}
          </AmanahTypography>
          {billing?.mock && (
            <AmanahBadge variant="neutral" className="uppercase tracking-wide">
              {t('mockPayments')}
            </AmanahBadge>
          )}
        </div>
        {billingError && (
          <AmanahTypography variant="caption" className="text-amber-800 dark:text-amber-200">
            {billingError}
          </AmanahTypography>
        )}
        {billing && (
          <>
            <ReviewRow
              label={t('payment')}
              value={
                billing.mock
                  ? t('prepaidWalletDev', { provider: billing.provider })
                  : t('prepaidWallet', { provider: billing.provider })
              }
            />
            <ReviewRow
              label={t('walletBalance')}
              value={
                <span className="inline-flex items-center gap-1.5">
                  <Wallet className="h-3.5 w-3.5" />
                  {formatPrice(billing.balance, billing.currency)}
                </span>
              }
            />
            <AmanahTypography variant="caption" muted className="mt-2">
              {t('billingSpendNote')}
            </AmanahTypography>
            {!walletOk && (
              <AmanahTypography variant="caption" className="mt-2 text-amber-800 dark:text-amber-200">
                {billing.status !== 'APPROVED' ? t('accountMustBeApproved') : t('walletEmpty')}{' '}
                <Link href="/ads-manager/account" className="font-semibold underline underline-offset-2">
                  {t('openAccountBilling')}
                </Link>
              </AmanahTypography>
            )}
          </>
        )}
      </AmanahCard>

      <AmanahCard variant="outlined" className="border-sky-500/30 bg-sky-500/10 p-4">
        <div className="flex items-start gap-2">
          <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0 text-sky-700 dark:text-sky-300" />
          <AmanahTypography variant="caption" className="text-sky-700 dark:text-sky-300">
            {t('reviewSubmitNote')}
          </AmanahTypography>
        </div>
      </AmanahCard>
    </div>
  );
}
