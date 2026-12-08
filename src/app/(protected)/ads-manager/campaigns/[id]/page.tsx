'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import { ArrowLeft, Plus, Pencil, Trash2, BarChart3 } from 'lucide-react';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import {
  useCampaignQuery,
  useAdSetMutations,
  useAdMutations,
  useAdvertiserAccessQuery,
} from '@/features/ads-manager/hooks';
import { CAMPAIGN_OBJECTIVE_OPTIONS } from '@/components/ads-manager/campaignForm';
import { AdSetEditor, AdEditor, useFocusedEntities } from '@/components/ads-manager/AdEntityEditors';
import { formatPrice } from '@/lib/formatPrice';
import { cn } from '@/lib/cn';
import { useDialogs } from '@/hooks/useDialogs';
import { useTranslations } from 'next-intl';
import { AmanahBadge, AmanahButton, AmanahCard, AmanahSkeleton, AmanahTypography } from '@/components/shared/amanah';

const STATUS_BADGE: Record<string, { variant: 'primary' | 'neutral' | 'success' | 'danger'; className?: string }> = {
  DRAFT: { variant: 'neutral' },
  PENDING_REVIEW: { variant: 'primary', className: 'bg-amber-500/15 text-amber-500' },
  ACTIVE: { variant: 'success' },
  PAUSED: { variant: 'primary', className: 'bg-amber-500/15 text-amber-500' },
  COMPLETED: { variant: 'primary', className: 'bg-sky-500/15 text-sky-500' },
  CANCELLED: { variant: 'danger' },
  REJECTED: { variant: 'danger' },
};

const STATUS_LABEL_KEY: Record<string, string> = {
  DRAFT: 'statusInDraft',
  PENDING_REVIEW: 'statusInReview',
  ACTIVE: 'statusActive',
  PAUSED: 'statusPaused',
  COMPLETED: 'statusCompleted',
  CANCELLED: 'statusCancelled',
  REJECTED: 'statusRejected',
};

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('adsManager');
  const badge = STATUS_BADGE[status] ?? STATUS_BADGE.DRAFT;
  const labelKey = STATUS_LABEL_KEY[status];
  return (
    <AmanahBadge variant={badge.variant} className={badge.className}>
      {labelKey ? t(labelKey) : status}
    </AmanahBadge>
  );
}

type Panel = 'none' | 'new-ad-set' | 'edit-ad-set' | 'new-ad' | 'edit-ad';

function Shell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('adsManager');
  return (
    <div className="flex flex-col">
      <DashboardNavbar
        title={t('title')}
        trailing={
          <>
            <SettingsButton />
            <SupportButton />
            <NotificationBellButton />
            <MessageButton />
            <ThemeSwitch />
            <ProfileIconDropdown />
          </>
        }
      />
      {children}
    </div>
  );
}

function CampaignDetailLoading() {
  return (
    <Shell>
      <div className="mx-auto w-full max-w-5xl space-y-3 p-6">
        <AmanahSkeleton className="h-8 w-64 rounded-lg" />
        <AmanahSkeleton className="h-64 rounded-2xl" />
      </div>
    </Shell>
  );
}

function IconActionButton({
  label,
  destructive,
  onClick,
  children,
}: {
  label: string;
  destructive?: boolean;
  onClick: () => void;
  children: React.ReactNode;
}) {
  return (
    <AmanahButton
      type="button"
      variant="ghost"
      size="small"
      aria-label={label}
      title={label}
      onClick={onClick}
      className={cn(
        '!min-h-0 !rounded-lg !p-2 !text-muted-foreground',
        destructive ? 'hover:!bg-destructive/10 hover:!text-destructive' : 'hover:!text-foreground',
      )}>
      {children}
    </AmanahButton>
  );
}

function CampaignDetailInner() {
  const t = useTranslations('adsManager');
  const params = useParams();
  const router = useRouter();
  const searchParams = useSearchParams();
  const campaignId = Number(params?.id);
  const hasValidId = Number.isFinite(campaignId) && campaignId > 0;
  const { data: campaign, isLoading, isError, error } = useCampaignQuery(hasValidId ? campaignId : undefined);
  const { data: access } = useAdvertiserAccessQuery();
  const canWrite = access?.role !== 'VIEWER';
  const { confirm } = useDialogs();

  const initialAdSetId = searchParams?.get('adSet') ?? null;
  const initialAdId = searchParams?.get('ad') ?? null;

  const [selectedAdSetId, setSelectedAdSetId] = useState<string | null>(initialAdSetId);
  const [panel, setPanel] = useState<Panel>(() => {
    if (initialAdId) return 'edit-ad';
    if (initialAdSetId) return 'edit-ad-set';
    return 'none';
  });
  const [editingAdId, setEditingAdId] = useState<string | null>(initialAdId);

  const { adSet, ad, adParentSet } = useFocusedEntities(
    campaign,
    selectedAdSetId,
    panel === 'edit-ad' ? editingAdId : null,
  );

  const { deleteAdSetMutation } = useAdSetMutations(hasValidId ? campaignId : 0);
  const activeAdSetId = selectedAdSetId ?? campaign?.adSets?.[0]?.id ?? '';
  const { deleteAdMutation } = useAdMutations(activeAdSetId);

  const selectedAdSet = useMemo(
    () => campaign?.adSets?.find((s) => s.id === selectedAdSetId) ?? campaign?.adSets?.[0] ?? null,
    [campaign, selectedAdSetId],
  );

  const statusLabel = (status: string) => {
    const key = STATUS_LABEL_KEY[status];
    return key ? t(key) : status;
  };

  if (!hasValidId) {
    return (
      <Shell>
        <AmanahTypography variant="body" muted className="p-6">
          {t('invalidCampaign')}
        </AmanahTypography>
      </Shell>
    );
  }

  if (isLoading) return <CampaignDetailLoading />;

  if (isError || !campaign) {
    return (
      <Shell>
        <div className="mx-auto max-w-5xl p-6">
          <Link
            href="/ads-manager"
            className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
            <ArrowLeft className="h-4 w-4" />
            {t('backToAdsManager')}
          </Link>
          <AmanahTypography variant="body" className="text-destructive">
            {error instanceof Error ? error.message : t('campaignNotFound')}
          </AmanahTypography>
        </div>
      </Shell>
    );
  }

  const objectiveOpt = CAMPAIGN_OBJECTIVE_OPTIONS.find((o) => o.value === campaign.objective);
  const objective = objectiveOpt ? t(objectiveOpt.labelKey) : campaign.objective;

  return (
    <Shell>
      <div className="mx-auto w-full max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href="/ads-manager"
              className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
              {t('backToAdsManager')}
            </Link>
            <AmanahTypography as="h1" variant="heading" className="text-2xl font-bold">
              {campaign.name}
            </AmanahTypography>
            <AmanahTypography variant="body" muted className="mt-1">
              {objective} · {statusLabel(campaign.status)}
            </AmanahTypography>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <AmanahButton
              variant="outline"
              size="small"
              leadingIcon={<BarChart3 className="h-4 w-4" />}
              onClick={() => router.push(`/ads-manager/campaigns/${campaign.id}/performance`)}>
              {t('viewPerformance')}
            </AmanahButton>
            {canWrite && (
              <AmanahButton
                variant="primary"
                size="small"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={() => {
                  setPanel('new-ad-set');
                  setSelectedAdSetId(null);
                }}>
                {t('addAdSet')}
              </AmanahButton>
            )}
          </div>
        </div>

        {panel === 'new-ad-set' && <AdSetEditor campaignId={campaign.id} onDone={() => setPanel('none')} />}
        {panel === 'edit-ad-set' && adSet && (
          <AdSetEditor campaignId={campaign.id} adSet={adSet} onDone={() => setPanel('none')} />
        )}
        {panel === 'new-ad' && selectedAdSet && <AdEditor adSetId={selectedAdSet.id} onDone={() => setPanel('none')} />}
        {panel === 'edit-ad' && ad && adParentSet && (
          <AdEditor adSetId={adParentSet.id} ad={ad} onDone={() => setPanel('none')} />
        )}

        <section className="space-y-3">
          <AmanahTypography as="h2" variant="title" className="text-lg font-semibold">
            {t('adSets')}
          </AmanahTypography>
          {(campaign.adSets ?? []).length === 0 ? (
            <AmanahCard variant="outlined" className="border-dashed border-border/60 p-8 text-center">
              <AmanahTypography variant="body" muted>
                {t('noAdSetsYetDescription')}
              </AmanahTypography>
            </AmanahCard>
          ) : (
            <div className="space-y-4">
              {(campaign.adSets ?? []).map((set) => (
                <AmanahCard
                  key={set.id}
                  variant="outlined"
                  className={cn(
                    'border-border/60 bg-card/40 p-4',
                    selectedAdSet?.id === set.id && 'ring-1 ring-primary/40',
                  )}>
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <AmanahButton
                      type="button"
                      variant="ghost"
                      onClick={() => setSelectedAdSetId(set.id)}
                      className="!h-auto !min-h-0 !justify-start !px-0 !py-0 text-left hover:!bg-transparent">
                      <div>
                        <div className="flex items-center gap-2">
                          <AmanahTypography variant="body" className="font-semibold">
                            {set.name}
                          </AmanahTypography>
                          <StatusBadge status={set.status} />
                        </div>
                        <AmanahTypography variant="body" muted className="mt-1">
                          {formatPrice(set.dailyBudget, set.currency)} {t('perDay')} ·{' '}
                          {new Date(set.startDate).toLocaleDateString()}
                          {set.endDate ? ` → ${new Date(set.endDate).toLocaleDateString()}` : ''}
                        </AmanahTypography>
                      </div>
                    </AmanahButton>
                    <div className="flex gap-1">
                      <IconActionButton
                        label={t('viewAdSetPerformance')}
                        onClick={() =>
                          router.push(
                            `/ads-manager/campaigns/${campaign.id}/performance?scope=adSet&entityId=${set.id}`,
                          )
                        }>
                        <BarChart3 className="h-4 w-4" />
                      </IconActionButton>
                      {canWrite && (
                        <IconActionButton
                          label={t('editAdSet')}
                          onClick={() => {
                            setSelectedAdSetId(set.id);
                            setPanel('edit-ad-set');
                          }}>
                          <Pencil className="h-4 w-4" />
                        </IconActionButton>
                      )}
                      {canWrite && (
                        <IconActionButton
                          label={t('deleteAdSet')}
                          destructive
                          onClick={() => {
                            confirm({
                              title: t('deleteAdSet'),
                              message: t('deleteAdSetConfirm'),
                              onConfirm: () => deleteAdSetMutation.mutate(set.id),
                            });
                          }}>
                          <Trash2 className="h-4 w-4" />
                        </IconActionButton>
                      )}
                    </div>
                  </div>

                  <div className="mt-4 border-t border-border/40 pt-4">
                    <div className="mb-3 flex items-center justify-between">
                      <AmanahTypography variant="label" className="font-semibold">
                        {t('ads')}
                      </AmanahTypography>
                      {canWrite && (
                        <AmanahButton
                          variant="outline"
                          size="small"
                          leadingIcon={<Plus className="h-3.5 w-3.5" />}
                          onClick={() => {
                            setSelectedAdSetId(set.id);
                            setPanel('new-ad');
                          }}>
                          {t('addAd')}
                        </AmanahButton>
                      )}
                    </div>
                    {set.ads.length === 0 ? (
                      <AmanahTypography variant="body" muted>
                        {t('noAdsInAdSet')}
                      </AmanahTypography>
                    ) : (
                      <ul className="space-y-2">
                        {set.ads.map((item) => (
                          <li
                            key={item.id}
                            className="flex items-center justify-between gap-3 rounded-xl bg-background/50 px-3 py-2">
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <AmanahTypography variant="body" className="truncate font-medium">
                                  {item.name}
                                </AmanahTypography>
                                <StatusBadge status={item.status} />
                              </div>
                              <AmanahTypography variant="caption" muted className="truncate">
                                {item.headline ?? t('noHeadline')}
                              </AmanahTypography>
                            </div>
                            <div className="flex shrink-0 gap-1">
                              <IconActionButton
                                label={t('viewAdPerformance')}
                                onClick={() =>
                                  router.push(
                                    `/ads-manager/campaigns/${campaign.id}/performance?scope=ad&entityId=${item.id}`,
                                  )
                                }>
                                <BarChart3 className="h-3.5 w-3.5" />
                              </IconActionButton>
                              {canWrite && (
                                <IconActionButton
                                  label={t('editAd')}
                                  onClick={() => {
                                    setSelectedAdSetId(set.id);
                                    setEditingAdId(item.id);
                                    setPanel('edit-ad');
                                  }}>
                                  <Pencil className="h-3.5 w-3.5" />
                                </IconActionButton>
                              )}
                              {canWrite && (
                                <IconActionButton
                                  label={t('deleteAd')}
                                  destructive
                                  onClick={() => {
                                    confirm({
                                      title: t('deleteAd'),
                                      message: t('deleteAdConfirm'),
                                      onConfirm: () => {
                                        setSelectedAdSetId(set.id);
                                        deleteAdMutation.mutate(item.id);
                                      },
                                    });
                                  }}>
                                  <Trash2 className="h-3.5 w-3.5" />
                                </IconActionButton>
                              )}
                            </div>
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </AmanahCard>
              ))}
            </div>
          )}
        </section>
      </div>
    </Shell>
  );
}

export default function CampaignDetailPage() {
  return (
    <Suspense fallback={<CampaignDetailLoading />}>
      <CampaignDetailInner />
    </Suspense>
  );
}
