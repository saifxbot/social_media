'use client';

import { useMemo, useState, useRef, Fragment } from 'react';
import Link from 'next/link';
import { useRouter } from 'next/navigation';
import { Megaphone, Plus, Pencil, Trash2, MoreHorizontal, BarChart3 } from 'lucide-react';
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
  useCampaignsQuery,
  useDeleteCampaignMutation,
  useToggleCampaignStatusMutation,
  useAdvertiserAccessQuery,
} from '@/features/ads-manager/hooks';
import { useDialogs } from '@/hooks/useDialogs';
import { useColumnVisibility } from '@/hooks/useColumnVisibility';
import { CAMPAIGN_OBJECTIVE_OPTIONS } from '@/components/ads-manager/campaignForm';
import {
  AdsManagerTabs,
  AdsManagerToolbar,
  AdsManagerTab,
  BreakdownKey,
} from '@/components/ads-manager/AdsManagerToolbar';
import { formatPrice } from '@/lib/formatPrice';
import { downloadCsv } from '@/lib/client/downloadCsv';
import { cn } from '@/lib/cn';
import { GetAdCampaign } from '@/types/definitions';
import { useTranslations } from 'next-intl';
import {
  AmanahBadge,
  AmanahButton,
  AmanahCampaignCard,
  AmanahCard,
  AmanahEmptyState,
  AmanahMenu,
  AmanahMenuItem,
  AmanahMenuSeparator,
  AmanahSkeleton,
  AmanahSwitch,
  AmanahTypography,
} from '@/components/shared/amanah';

const CAMPAIGN_COLUMNS = [
  { id: 'name', labelKey: 'colCampaign' },
  { id: 'objective', labelKey: 'colObjective' },
  { id: 'delivery', labelKey: 'colDelivery' },
  { id: 'budget', labelKey: 'colBudget' },
  { id: 'adSets', labelKey: 'colAdSets' },
  { id: 'ads', labelKey: 'colAds' },
  { id: 'created', labelKey: 'colCreated' },
] as const;

const AD_SET_COLUMNS = [
  { id: 'name', labelKey: 'colAdSet' },
  { id: 'campaign', labelKey: 'colCampaign' },
  { id: 'budget', labelKey: 'colBudget' },
  { id: 'delivery', labelKey: 'colDelivery' },
  { id: 'ads', labelKey: 'colAds' },
  { id: 'schedule', labelKey: 'colSchedule' },
] as const;

const AD_COLUMNS = [
  { id: 'name', labelKey: 'colAd' },
  { id: 'campaign', labelKey: 'colCampaign' },
  { id: 'adSet', labelKey: 'colAdSet' },
  { id: 'delivery', labelKey: 'colDelivery' },
  { id: 'headline', labelKey: 'colHeadline' },
] as const;

const CAMPAIGN_COLUMN_IDS = CAMPAIGN_COLUMNS.map((c) => c.id);
const AD_SET_COLUMN_IDS = AD_SET_COLUMNS.map((c) => c.id);
const AD_COLUMN_IDS = AD_COLUMNS.map((c) => c.id);

const STATUS_BADGE: Record<string, { variant: 'primary' | 'neutral' | 'success' | 'danger'; className?: string }> = {
  DRAFT: { variant: 'neutral' },
  PENDING_REVIEW: { variant: 'primary', className: 'bg-amber-500/15 text-amber-500' },
  ACTIVE: { variant: 'success' },
  PAUSED: { variant: 'primary', className: 'bg-amber-500/15 text-amber-500' },
  COMPLETED: { variant: 'primary', className: 'bg-sky-500/15 text-sky-500' },
  CANCELLED: { variant: 'danger' },
  REJECTED: { variant: 'danger' },
};

function statusLabel(status: string, t: (key: string) => string) {
  if (status === 'DRAFT') return t('statusInDraft');
  if (status === 'PENDING_REVIEW') return t('statusInReview');
  if (status === 'ACTIVE') return t('statusActive');
  if (status === 'PAUSED') return t('statusPaused');
  if (status === 'COMPLETED') return t('statusCompleted');
  if (status === 'CANCELLED') return t('statusCancelled');
  if (status === 'REJECTED') return t('statusRejected');
  return status.charAt(0) + status.slice(1).toLowerCase().replace('_', ' ');
}

function objectiveLabel(objective: GetAdCampaign['objective'], t: (key: string) => string) {
  const opt = CAMPAIGN_OBJECTIVE_OPTIONS.find((o) => o.value === objective);
  return opt ? t(opt.labelKey) : objective;
}

function matchesSearch(haystack: string, query: string) {
  return haystack.toLowerCase().includes(query.trim().toLowerCase());
}

export default function AdsManagerPage() {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const router = useRouter();
  const { data: campaigns, isLoading } = useCampaignsQuery();
  const { data: access } = useAdvertiserAccessQuery();
  // Viewer role is read-only; Owner/Editor (and while access is still loading) can write.
  const canWrite = access?.role !== 'VIEWER';
  // No account yet, or account not yet approved by an admin.
  const isApproved = access?.status === 'APPROVED';

  const goToCreate = () => {
    router.push(isApproved ? '/ads-manager/campaigns/new' : '/ads-manager/account');
  };

  const deleteCampaignMutation = useDeleteCampaignMutation();
  const toggleStatusMutation = useToggleCampaignStatusMutation();
  const { confirm } = useDialogs();

  const [tab, setTab] = useState<AdsManagerTab>('campaigns');
  const [search, setSearch] = useState('');
  const [breakdown, setBreakdown] = useState<BreakdownKey>('none');

  const campaignCols = useColumnVisibility('ads-manager-campaigns-cols', CAMPAIGN_COLUMN_IDS);
  const adSetCols = useColumnVisibility('ads-manager-adsets-cols', AD_SET_COLUMN_IDS);
  const adCols = useColumnVisibility('ads-manager-ads-cols', AD_COLUMN_IDS);

  const allCampaigns = campaigns ?? [];

  const flatAdSets = useMemo(
    () =>
      allCampaigns.flatMap((c) =>
        (c.adSets ?? []).map((adSet) => ({
          ...adSet,
          campaignId: c.id,
          campaignName: c.name,
          campaignObjective: c.objective,
        })),
      ),
    [allCampaigns],
  );

  const flatAds = useMemo(
    () =>
      allCampaigns.flatMap((c) =>
        (c.adSets ?? []).flatMap((adSet) =>
          adSet.ads.map((ad) => ({
            ...ad,
            adSetId: adSet.id,
            adSetName: adSet.name,
            campaignId: c.id,
            campaignName: c.name,
            campaignObjective: c.objective,
          })),
        ),
      ),
    [allCampaigns],
  );

  const filteredCampaigns = allCampaigns.filter(
    (c) =>
      matchesSearch(c.name, search) ||
      matchesSearch(String(c.id), search) ||
      matchesSearch(c.status, search) ||
      matchesSearch(objectiveLabel(c.objective, t), search),
  );

  const filteredAdSets = flatAdSets.filter(
    (s) =>
      matchesSearch(s.name, search) ||
      matchesSearch(s.campaignName, search) ||
      matchesSearch(s.status, search) ||
      matchesSearch(s.id, search),
  );

  const filteredAds = flatAds.filter(
    (a) =>
      matchesSearch(a.name, search) ||
      matchesSearch(a.campaignName, search) ||
      matchesSearch(a.adSetName, search) ||
      matchesSearch(a.status, search) ||
      matchesSearch(a.id, search),
  );

  const activeColumns = tab === 'campaigns' ? CAMPAIGN_COLUMNS : tab === 'ad-sets' ? AD_SET_COLUMNS : AD_COLUMNS;
  const activeVisibility = tab === 'campaigns' ? campaignCols : tab === 'ad-sets' ? adSetCols : adCols;

  const handleDelete = (campaignId: number) => {
    confirm({
      title: t('deleteCampaign'),
      message: t('deleteCampaignConfirm'),
      onConfirm: () => deleteCampaignMutation.mutate(campaignId),
    });
  };

  const handleToggleStatus = (campaign: GetAdCampaign) => {
    const nextStatus = campaign.status === 'ACTIVE' ? 'PAUSED' : 'ACTIVE';
    toggleStatusMutation.mutate({ campaignId: campaign.id, status: nextStatus });
  };

  const handleDownload = () => {
    if (tab === 'campaigns') {
      const headers = CAMPAIGN_COLUMNS.filter((c) => campaignCols.isColumnVisible(c.id)).map((c) => t(c.labelKey));
      const rows = filteredCampaigns.map((c) =>
        CAMPAIGN_COLUMNS.filter((col) => campaignCols.isColumnVisible(col.id)).map((col) => {
          switch (col.id) {
            case 'name':
              return c.name;
            case 'objective':
              return objectiveLabel(c.objective, t);
            case 'delivery':
              return statusLabel(c.status, t);
            case 'budget':
              return c.adSet ? formatPrice(c.adSet.dailyBudget, c.adSet.currency) : '';
            case 'adSets':
              return c.adSets?.length ?? 0;
            case 'ads':
              return c.adSets?.reduce((n, s) => n + s.ads.length, 0) ?? 0;
            case 'created':
              return new Date(c.createdAt).toISOString().slice(0, 10);
            default:
              return '';
          }
        }),
      );
      downloadCsv(`campaigns-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
      return;
    }

    if (tab === 'ad-sets') {
      const headers = AD_SET_COLUMNS.filter((c) => adSetCols.isColumnVisible(c.id)).map((c) => t(c.labelKey));
      const rows = filteredAdSets.map((s) =>
        AD_SET_COLUMNS.filter((col) => adSetCols.isColumnVisible(col.id)).map((col) => {
          switch (col.id) {
            case 'name':
              return s.name;
            case 'campaign':
              return s.campaignName;
            case 'budget':
              return formatPrice(s.dailyBudget, s.currency);
            case 'delivery':
              return statusLabel(s.status, t);
            case 'ads':
              return s.ads.length;
            case 'schedule':
              return `${new Date(s.startDate).toISOString().slice(0, 10)}${
                s.endDate ? ` → ${new Date(s.endDate).toISOString().slice(0, 10)}` : ''
              }`;
            default:
              return '';
          }
        }),
      );
      downloadCsv(`ad-sets-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
      return;
    }

    const headers = AD_COLUMNS.filter((c) => adCols.isColumnVisible(c.id)).map((c) => t(c.labelKey));
    const rows = filteredAds.map((a) =>
      AD_COLUMNS.filter((col) => adCols.isColumnVisible(col.id)).map((col) => {
        switch (col.id) {
          case 'name':
            return a.name;
          case 'campaign':
            return a.campaignName;
          case 'adSet':
            return a.adSetName;
          case 'delivery':
            return statusLabel(a.status, t);
          case 'headline':
            return a.headline ?? '';
          default:
            return '';
        }
      }),
    );
    downloadCsv(`ads-${new Date().toISOString().slice(0, 10)}.csv`, headers, rows);
  };

  const groupKey = (item: {
    objective?: string;
    status: string;
    createdAt?: Date | string;
    campaignObjective?: string;
  }) => {
    if (breakdown === 'objective') return item.objective ?? item.campaignObjective ?? t('other');
    if (breakdown === 'status') return statusLabel(item.status, t);
    if (breakdown === 'day' && item.createdAt) return new Date(item.createdAt).toISOString().slice(0, 10);
    return null;
  };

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

      <div className="p-6 print:p-0">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div>
            <AmanahTypography as="h1" variant="heading" className="text-2xl font-bold">
              {t('tabCampaigns')}
            </AmanahTypography>
            <AmanahTypography variant="body" muted className="mt-1">
              {t('campaignsSubtitle')}
            </AmanahTypography>
          </div>
          <div className="flex shrink-0 items-center gap-2">
            <Link href="/ads-manager/account">
              <AmanahButton variant="outline" size="medium">
                {t('accountBilling')}
              </AmanahButton>
            </Link>
            {canWrite && (
              <AmanahButton
                variant="primary"
                size="medium"
                leadingIcon={<Plus className="h-4 w-4" />}
                onClick={goToCreate}>
                {tCommon('create')}
              </AmanahButton>
            )}
          </div>
        </div>

        <AdsManagerTabs
          tab={tab}
          onTabChange={setTab}
          counts={{
            campaigns: allCampaigns.length,
            adSets: flatAdSets.length,
            ads: flatAds.length,
          }}
        />

        <AdsManagerToolbar
          search={search}
          onSearchChange={setSearch}
          columns={activeColumns.map((c) => ({ id: c.id, label: t(c.labelKey) }))}
          isColumnVisible={activeVisibility.isColumnVisible}
          onToggleColumn={activeVisibility.toggleColumn}
          onResetColumns={activeVisibility.resetColumns}
          breakdown={breakdown}
          onBreakdownChange={setBreakdown}
          onDownload={handleDownload}
          onPrint={() => window.print()}
        />

        {isLoading ? (
          <div className="space-y-2">
            {[...Array(4)].map((_, i) => (
              <AmanahSkeleton key={i} className="h-14 rounded-xl" />
            ))}
          </div>
        ) : tab === 'campaigns' ? (
          filteredCampaigns.length === 0 ? (
            <EmptyState canWrite={canWrite} onCreate={goToCreate} />
          ) : (
            <CampaignsTable
              campaigns={filteredCampaigns}
              isColumnVisible={campaignCols.isColumnVisible}
              breakdown={breakdown}
              groupKey={groupKey}
              onDelete={handleDelete}
              onToggleStatus={handleToggleStatus}
              togglingCampaignId={
                toggleStatusMutation.isPending ? toggleStatusMutation.variables?.campaignId ?? null : null
              }
              canWrite={canWrite}
            />
          )
        ) : tab === 'ad-sets' ? (
          filteredAdSets.length === 0 ? (
            <EmptyState message={t('noAdSetsMatch')} />
          ) : (
            <AdSetsTable
              adSets={filteredAdSets}
              isColumnVisible={adSetCols.isColumnVisible}
              breakdown={breakdown}
              groupKey={groupKey}
            />
          )
        ) : filteredAds.length === 0 ? (
          <EmptyState message={t('noAdsMatch')} />
        ) : (
          <AdsTable
            ads={filteredAds}
            isColumnVisible={adCols.isColumnVisible}
            breakdown={breakdown}
            groupKey={groupKey}
          />
        )}
      </div>
    </div>
  );
}

function EmptyState({
  message,
  canWrite = true,
  onCreate,
}: {
  message?: string;
  canWrite?: boolean;
  onCreate?: () => void;
}) {
  const t = useTranslations('adsManager');
  return (
    <AmanahEmptyState
      className="rounded-3xl border border-dashed border-border/60 bg-card/30 py-24"
      icon={<Megaphone className="h-9 w-9 text-primary" />}
      title={message ?? t('noCampaignsYet')}
      description={message ? undefined : t('noCampaignsDescription')}
      actionLabel={!message && canWrite ? t('createFirstCampaign') : undefined}
      onAction={onCreate}
    />
  );
}

function StatusBadge({ status }: { status: string }) {
  const t = useTranslations('adsManager');
  const cfg = STATUS_BADGE[status] ?? STATUS_BADGE.DRAFT;
  return (
    <AmanahBadge variant={cfg.variant} className={cfg.className}>
      {statusLabel(status, t)}
    </AmanahBadge>
  );
}

function CampaignsTable({
  campaigns,
  isColumnVisible,
  breakdown,
  groupKey,
  onDelete,
  onToggleStatus,
  togglingCampaignId,
  canWrite,
}: {
  campaigns: GetAdCampaign[];
  isColumnVisible: (id: string) => boolean;
  breakdown: BreakdownKey;
  groupKey: (item: GetAdCampaign) => string | null;
  onDelete: (id: number) => void;
  onToggleStatus: (campaign: GetAdCampaign) => void;
  togglingCampaignId: number | null;
  canWrite: boolean;
}) {
  const t = useTranslations('adsManager');
  const groups = useMemo(() => {
    if (breakdown === 'none') return [{ key: null as string | null, rows: campaigns }];
    const map = new Map<string, GetAdCampaign[]>();
    for (const c of campaigns) {
      const key = groupKey(c) ?? t('other');
      map.set(key, [...(map.get(key) ?? []), c]);
    }
    return [...map.entries()].map(([key, rows]) => ({ key, rows }));
  }, [campaigns, breakdown, groupKey]);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-border/60 bg-card/40 md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              <th className="w-28 px-4 py-3 print:hidden">{t('onOff')}</th>
              {isColumnVisible('name') && <th className="px-4 py-3">{t('colCampaign')}</th>}
              {isColumnVisible('objective') && <th className="px-4 py-3">{t('stepObjective')}</th>}
              {isColumnVisible('delivery') && <th className="px-4 py-3">{t('colDelivery')}</th>}
              {isColumnVisible('budget') && <th className="px-4 py-3">{t('colBudget')}</th>}
              {isColumnVisible('adSets') && <th className="px-4 py-3">{t('adSets')}</th>}
              {isColumnVisible('ads') && <th className="px-4 py-3">{t('ads')}</th>}
              {isColumnVisible('created') && <th className="px-4 py-3">{t('colCreated')}</th>}
              <th className="px-4 py-3 print:hidden" />
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.key ?? 'all'}>
                {group.key && (
                  <tr className="bg-accent/20">
                    <td
                      colSpan={9}
                      className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.key} · {group.rows.length}
                    </td>
                  </tr>
                )}
                {group.rows.map((campaign) => (
                  <CampaignRow
                    key={campaign.id}
                    campaign={campaign}
                    isColumnVisible={isColumnVisible}
                    onDelete={onDelete}
                    onToggleStatus={onToggleStatus}
                    isToggling={togglingCampaignId === campaign.id}
                    canWrite={canWrite}
                  />
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-4 md:hidden">
        {groups.map((group) => (
          <div key={group.key ?? 'all'} className="space-y-3">
            {group.key && (
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.key} · {group.rows.length}
              </p>
            )}
            <div className="grid gap-3">
              {group.rows.map((campaign) => {
                const adSetsCount = campaign.adSets?.length ?? 0;
                const adsCount = campaign.adSets?.reduce((n, s) => n + s.ads.length, 0) ?? 0;
                const canToggle = canWrite && (campaign.status === 'ACTIVE' || campaign.status === 'PAUSED');
                const isActive = campaign.status === 'ACTIVE';
                const isToggling = togglingCampaignId === campaign.id;
                return (
                  <AmanahCampaignCard
                    key={campaign.id}
                    name={
                      <Link href={`/ads-manager/campaigns/${campaign.id}`} className="hover:underline">
                        {campaign.name}
                      </Link>
                    }
                    objective={objectiveLabel(campaign.objective, t)}
                    status={campaign.status}
                    budget={
                      campaign.adSet ? (
                        <>
                          {formatPrice(campaign.adSet.dailyBudget, campaign.adSet.currency)}
                          <span className="text-[var(--amanah-text-muted)]"> {t('perDay')}</span>
                        </>
                      ) : undefined
                    }
                    spent={t('adSetsCount', { count: adSetsCount })}
                    impressions={t('adsCountLabel', { count: adsCount })}
                    clicks={new Date(campaign.createdAt).toLocaleDateString(undefined, {
                      month: 'short',
                      day: 'numeric',
                    })}
                    action={
                      <div className="flex items-center justify-between gap-3">
                        <AmanahSwitch
                          checked={isActive}
                          disabled={!canToggle || isToggling}
                          onChange={() => onToggleStatus(campaign)}
                          aria-label={isActive ? t('deactivateCampaign') : t('activateCampaign')}
                          label={isToggling ? t('updating') : isActive ? t('statusActive') : t('statusPaused')}
                        />
                        <div className="flex items-center gap-1">
                          <Link
                            href={`/ads-manager/campaigns/${campaign.id}/performance`}
                            className="rounded-full p-1.5 text-[var(--amanah-text-muted)] transition hover:bg-[var(--amanah-hover)]"
                            aria-label={t('viewPerformance')}>
                            <BarChart3 className="h-4 w-4" />
                          </Link>
                          {canWrite && campaign.status === 'DRAFT' && (
                            <AmanahButton
                              type="button"
                              variant="ghost"
                              size="small"
                              onClick={() => onDelete(campaign.id)}
                              aria-label={t('deleteCampaign')}
                              className="!min-h-0 !rounded-full !p-1.5 !text-destructive hover:!bg-destructive/10">
                              <Trash2 className="h-4 w-4" />
                            </AmanahButton>
                          )}
                        </div>
                      </div>
                    }
                  />
                );
              })}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function CampaignRow({
  campaign,
  isColumnVisible,
  onDelete,
  onToggleStatus,
  isToggling,
  canWrite,
}: {
  campaign: GetAdCampaign;
  isColumnVisible: (id: string) => boolean;
  onDelete: (id: number) => void;
  onToggleStatus: (campaign: GetAdCampaign) => void;
  isToggling: boolean;
  canWrite: boolean;
}) {
  const t = useTranslations('adsManager');
  const [menuOpen, setMenuOpen] = useState(false);
  const [menuPos, setMenuPos] = useState<{ top: number; right: number } | null>(null);
  const buttonRef = useRef<HTMLButtonElement>(null);
  const adSetsCount = campaign.adSets?.length ?? 0;
  const adsCount = campaign.adSets?.reduce((n, s) => n + s.ads.length, 0) ?? 0;
  const canToggle = canWrite && (campaign.status === 'ACTIVE' || campaign.status === 'PAUSED');
  const isActive = campaign.status === 'ACTIVE';

  const closeMenu = () => {
    setMenuOpen(false);
    setMenuPos(null);
  };

  const openMenu = () => {
    const rect = buttonRef.current?.getBoundingClientRect();
    if (rect) {
      setMenuPos({
        top: rect.bottom + 8,
        right: window.innerWidth - rect.right,
      });
    }
    setMenuOpen(true);
  };

  return (
    <tr className="border-b border-border/40 last:border-0 hover:bg-accent/20">
      <td className="px-4 py-3 print:hidden">
        <AmanahSwitch
          checked={isActive}
          disabled={!canToggle || isToggling}
          onChange={() => onToggleStatus(campaign)}
          title={
            !canWrite
              ? t('viewerCannotChangeDelivery')
              : !canToggle
              ? t('onlyActiveOrPausedToggle')
              : isActive
              ? t('deactivateCampaign')
              : t('activateCampaign')
          }
          aria-label={isActive ? t('deactivateCampaign') : t('activateCampaign')}
        />
      </td>
      {isColumnVisible('name') && (
        <td className="px-4 py-3">
          <Link href={`/ads-manager/campaigns/${campaign.id}`} className="font-medium text-foreground hover:underline">
            {campaign.name}
          </Link>
        </td>
      )}
      {isColumnVisible('objective') && (
        <td className="px-4 py-3 text-sm text-muted-foreground">{objectiveLabel(campaign.objective, t)}</td>
      )}
      {isColumnVisible('delivery') && (
        <td className="px-4 py-3">
          <StatusBadge status={campaign.status} />
        </td>
      )}
      {isColumnVisible('budget') && (
        <td className="px-4 py-3 text-sm text-foreground">
          {campaign.adSet ? (
            <>
              {formatPrice(campaign.adSet.dailyBudget, campaign.adSet.currency)}
              <span className="text-muted-foreground">{t('perDay')}</span>
            </>
          ) : (
            <span className="text-muted-foreground">—</span>
          )}
        </td>
      )}
      {isColumnVisible('adSets') && <td className="px-4 py-3 text-sm">{adSetsCount}</td>}
      {isColumnVisible('ads') && <td className="px-4 py-3 text-sm">{adsCount}</td>}
      {isColumnVisible('created') && (
        <td className="px-4 py-3 text-sm text-muted-foreground">
          {new Date(campaign.createdAt).toLocaleDateString(undefined, {
            month: 'short',
            day: 'numeric',
            year: 'numeric',
          })}
        </td>
      )}
      <td className="px-4 py-3 text-right print:hidden">
        <AmanahButton
          ref={buttonRef}
          type="button"
          variant="ghost"
          size="small"
          onClick={() => (menuOpen ? closeMenu() : openMenu())}
          aria-label={t('campaignOptions')}
          aria-expanded={menuOpen}
          aria-haspopup="menu"
          className={cn(
            '!min-h-0 !rounded-full !p-1.5 !text-muted-foreground',
            menuOpen && '!bg-[var(--amanah-hover)] !text-foreground',
          )}>
          <MoreHorizontal className="h-4 w-4" />
        </AmanahButton>
        {menuOpen && menuPos && (
          <>
            <div className="fixed inset-0 z-40" onClick={closeMenu} aria-hidden />
            <div className="fixed z-50" style={{ top: menuPos.top, right: menuPos.right }}>
              <AmanahMenu className="min-w-[220px] py-1">
                <AmanahMenuItem
                  as={Link}
                  href={`/ads-manager/campaigns/${campaign.id}`}
                  icon={<Pencil className="h-4 w-4 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5"
                  onClick={closeMenu}>
                  Manage
                </AmanahMenuItem>
                <AmanahMenuItem
                  as={Link}
                  href={`/ads-manager/campaigns/${campaign.id}/performance`}
                  icon={<BarChart3 className="h-4 w-4 text-[var(--amanah-text-muted)]" />}
                  className="!px-4 !py-2.5"
                  onClick={closeMenu}>
                  View performance
                </AmanahMenuItem>
                {canWrite && campaign.status === 'DRAFT' && (
                  <>
                    <AmanahMenuSeparator className="!my-1" />
                    <AmanahMenuItem
                      icon={<Trash2 className="h-4 w-4 text-[var(--amanah-accent-red)]" />}
                      className="!px-4 !py-2.5 !text-[var(--amanah-accent-red)]"
                      onClick={() => {
                        closeMenu();
                        onDelete(campaign.id);
                      }}>
                      Delete
                    </AmanahMenuItem>
                  </>
                )}
              </AmanahMenu>
            </div>
          </>
        )}
      </td>
    </tr>
  );
}

function AdSetsTable({
  adSets,
  isColumnVisible,
  breakdown,
  groupKey,
}: {
  adSets: Array<
    GetAdCampaign['adSets'][number] & {
      campaignId: number;
      campaignName: string;
      campaignObjective: GetAdCampaign['objective'];
    }
  >;
  isColumnVisible: (id: string) => boolean;
  breakdown: BreakdownKey;
  groupKey: (item: { status: string; campaignObjective?: string; createdAt?: Date | string }) => string | null;
}) {
  const t = useTranslations('adsManager');
  const groups = useMemo(() => {
    if (breakdown === 'none') return [{ key: null as string | null, rows: adSets }];
    const map = new Map<string, typeof adSets>();
    for (const s of adSets) {
      const key = groupKey(s) ?? t('other');
      map.set(key, [...(map.get(key) ?? []), s]);
    }
    return [...map.entries()].map(([key, rows]) => ({ key, rows }));
  }, [adSets, breakdown, groupKey]);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-border/60 bg-card/40 md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {isColumnVisible('name') && <th className="px-4 py-3">{t('reviewAdSet')}</th>}
              {isColumnVisible('campaign') && <th className="px-4 py-3">{t('colCampaign')}</th>}
              {isColumnVisible('budget') && <th className="px-4 py-3">{t('colBudget')}</th>}
              {isColumnVisible('delivery') && <th className="px-4 py-3">{t('colDelivery')}</th>}
              {isColumnVisible('ads') && <th className="px-4 py-3">{t('ads')}</th>}
              {isColumnVisible('schedule') && <th className="px-4 py-3">{t('schedule')}</th>}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.key ?? 'all'}>
                {group.key && (
                  <tr className="bg-accent/20">
                    <td
                      colSpan={6}
                      className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.key} · {group.rows.length}
                    </td>
                  </tr>
                )}
                {group.rows.map((adSet) => (
                  <tr key={adSet.id} className="border-b border-border/40 last:border-0 hover:bg-accent/20">
                    {isColumnVisible('name') && (
                      <td className="px-4 py-3">
                        <Link
                          href={`/ads-manager/campaigns/${adSet.campaignId}?adSet=${adSet.id}`}
                          className="font-medium hover:underline">
                          {adSet.name}
                        </Link>
                      </td>
                    )}
                    {isColumnVisible('campaign') && (
                      <td className="px-4 py-3 text-sm text-muted-foreground">{adSet.campaignName}</td>
                    )}
                    {isColumnVisible('budget') && (
                      <td className="px-4 py-3 text-sm">
                        {formatPrice(adSet.dailyBudget, adSet.currency)}
                        <span className="text-muted-foreground">{t('perDay')}</span>
                      </td>
                    )}
                    {isColumnVisible('delivery') && (
                      <td className="px-4 py-3">
                        <StatusBadge status={adSet.status} />
                      </td>
                    )}
                    {isColumnVisible('ads') && <td className="px-4 py-3 text-sm">{adSet.ads.length}</td>}
                    {isColumnVisible('schedule') && (
                      <td className="px-4 py-3 text-sm text-muted-foreground">
                        {new Date(adSet.startDate).toLocaleDateString()}
                        {adSet.endDate ? ` → ${new Date(adSet.endDate).toLocaleDateString()}` : ''}
                      </td>
                    )}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-4 md:hidden">
        {groups.map((group) => (
          <div key={group.key ?? 'all'} className="space-y-3">
            {group.key && (
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.key} · {group.rows.length}
              </p>
            )}
            <div className="grid gap-3">
              {group.rows.map((adSet) => (
                <AmanahCard key={adSet.id} variant="outlined" className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link
                        href={`/ads-manager/campaigns/${adSet.campaignId}?adSet=${adSet.id}`}
                        className="block truncate">
                        <AmanahTypography variant="title" className="hover:underline">
                          {adSet.name}
                        </AmanahTypography>
                      </Link>
                      <AmanahTypography variant="caption" muted className="mt-1 truncate">
                        {adSet.campaignName}
                      </AmanahTypography>
                    </div>
                    <StatusBadge status={adSet.status} />
                  </div>
                  <div className="mt-4 grid grid-cols-2 gap-3">
                    <div>
                      <AmanahTypography variant="metadata" muted>
                        Budget
                      </AmanahTypography>
                      <p className="mt-0.5 text-sm font-semibold text-[var(--amanah-text)]">
                        {formatPrice(adSet.dailyBudget, adSet.currency)} / day
                      </p>
                    </div>
                    <div>
                      <AmanahTypography variant="metadata" muted>
                        Ads
                      </AmanahTypography>
                      <p className="mt-0.5 text-sm font-semibold text-[var(--amanah-text)]">{adSet.ads.length}</p>
                    </div>
                    <div className="col-span-2">
                      <AmanahTypography variant="metadata" muted>
                        Schedule
                      </AmanahTypography>
                      <p className="mt-0.5 text-sm text-[var(--amanah-text)]">
                        {new Date(adSet.startDate).toLocaleDateString()}
                        {adSet.endDate ? ` → ${new Date(adSet.endDate).toLocaleDateString()}` : ''}
                      </p>
                    </div>
                  </div>
                </AmanahCard>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}

function AdsTable({
  ads,
  isColumnVisible,
  breakdown,
  groupKey,
}: {
  ads: Array<{
    id: string;
    name: string;
    status: string;
    headline: string | null;
    adSetId: string;
    adSetName: string;
    campaignId: number;
    campaignName: string;
    campaignObjective: GetAdCampaign['objective'];
    createdAt: Date | string;
  }>;
  isColumnVisible: (id: string) => boolean;
  breakdown: BreakdownKey;
  groupKey: (item: { status: string; campaignObjective?: string; createdAt?: Date | string }) => string | null;
}) {
  const t = useTranslations('adsManager');
  const groups = useMemo(() => {
    if (breakdown === 'none') return [{ key: null as string | null, rows: ads }];
    const map = new Map<string, typeof ads>();
    for (const a of ads) {
      const key = groupKey(a) ?? t('other');
      map.set(key, [...(map.get(key) ?? []), a]);
    }
    return [...map.entries()].map(([key, rows]) => ({ key, rows }));
  }, [ads, breakdown, groupKey]);

  return (
    <>
      <div className="hidden overflow-x-auto rounded-2xl border border-border/60 bg-card/40 md:block">
        <table className="w-full text-left">
          <thead>
            <tr className="border-b border-border/60 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
              {isColumnVisible('name') && <th className="px-4 py-3">{t('reviewAd')}</th>}
              {isColumnVisible('campaign') && <th className="px-4 py-3">{t('colCampaign')}</th>}
              {isColumnVisible('adSet') && <th className="px-4 py-3">{t('reviewAdSet')}</th>}
              {isColumnVisible('delivery') && <th className="px-4 py-3">{t('colDelivery')}</th>}
              {isColumnVisible('headline') && <th className="px-4 py-3">{t('headline')}</th>}
            </tr>
          </thead>
          <tbody>
            {groups.map((group) => (
              <Fragment key={group.key ?? 'all'}>
                {group.key && (
                  <tr className="bg-accent/20">
                    <td
                      colSpan={5}
                      className="px-4 py-2 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                      {group.key} · {group.rows.length}
                    </td>
                  </tr>
                )}
                {group.rows.map((ad) => (
                  <tr key={ad.id} className="border-b border-border/40 last:border-0 hover:bg-accent/20">
                    {isColumnVisible('name') && (
                      <td className="px-4 py-3">
                        <Link
                          href={`/ads-manager/campaigns/${ad.campaignId}?ad=${ad.id}`}
                          className="font-medium hover:underline">
                          {ad.name}
                        </Link>
                      </td>
                    )}
                    {isColumnVisible('campaign') && (
                      <td className="px-4 py-3 text-sm text-muted-foreground">{ad.campaignName}</td>
                    )}
                    {isColumnVisible('adSet') && (
                      <td className="px-4 py-3 text-sm text-muted-foreground">{ad.adSetName}</td>
                    )}
                    {isColumnVisible('delivery') && (
                      <td className="px-4 py-3">
                        <StatusBadge status={ad.status} />
                      </td>
                    )}
                    {isColumnVisible('headline') && (
                      <td className="px-4 py-3 text-sm text-muted-foreground">{ad.headline ?? '—'}</td>
                    )}
                  </tr>
                ))}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>

      <div className="space-y-4 md:hidden">
        {groups.map((group) => (
          <div key={group.key ?? 'all'} className="space-y-3">
            {group.key && (
              <p className="px-1 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                {group.key} · {group.rows.length}
              </p>
            )}
            <div className="grid gap-3">
              {group.rows.map((ad) => (
                <AmanahCard key={ad.id} variant="outlined" className="p-4">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 flex-1">
                      <Link href={`/ads-manager/campaigns/${ad.campaignId}?ad=${ad.id}`} className="block truncate">
                        <AmanahTypography variant="title" className="hover:underline">
                          {ad.name}
                        </AmanahTypography>
                      </Link>
                      <AmanahTypography variant="caption" muted className="mt-1 truncate">
                        {ad.campaignName} · {ad.adSetName}
                      </AmanahTypography>
                    </div>
                    <StatusBadge status={ad.status} />
                  </div>
                  {ad.headline && (
                    <p className="mt-3 truncate text-sm text-[var(--amanah-text-muted)]">{ad.headline}</p>
                  )}
                </AmanahCard>
              ))}
            </div>
          </div>
        ))}
      </div>
    </>
  );
}
