'use client';

import { Suspense, useMemo, useState } from 'react';
import Link from 'next/link';
import { useParams, useSearchParams } from 'next/navigation';
import { useQuery } from '@tanstack/react-query';
import { ArrowLeft, BarChart3, MousePointerClick, Eye, Heart, Percent } from 'lucide-react';
import {
  Area,
  AreaChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { formatAdsMoney } from '@/lib/formatPrice';
import { useTranslations } from 'next-intl';
import { AmanahButton, AmanahChip, AmanahSelect } from '@/components/shared/amanah';

type PerformanceResponse = {
  campaignId: number;
  scope: 'campaign' | 'adSet' | 'ad';
  entityId: string;
  title: string;
  subtitle: string;
  days: number;
  currency: string;
  totals: {
    impressions: number;
    clicks: number;
    likes: number;
    spend: number;
    budget: number;
    ctr: number;
    engagementRate: number;
  };
  series: Array<{
    date: string;
    label: string;
    impressions: number;
    clicks: number;
    likes: number;
    spend: number;
  }>;
  breakdown: Array<{
    id: string;
    name: string;
    type: 'adSet' | 'ad';
    status: string;
    impressions: number;
    clicks: number;
    likes: number;
    ctr: number;
  }>;
  entities: {
    campaign: { id: number; name: string; status: string };
    adSets: Array<{ id: string; name: string; status: string }>;
    ads: Array<{ id: string; name: string; status: string; adSetId: string }>;
  };
};

async function fetchPerformance(
  campaignId: string,
  scope: string,
  entityId: string | null,
  days: number,
  failedMessage: string,
): Promise<PerformanceResponse> {
  const params = new URLSearchParams({ scope, days: String(days) });
  if (entityId) params.set('entityId', entityId);
  const res = await fetch(`/api/ads-manager/campaigns/${campaignId}/performance?${params}`);
  if (!res.ok) {
    const err = await res.json().catch(() => ({}));
    throw new Error(err.error || failedMessage);
  }
  return res.json();
}

function Shell({ children }: { children: React.ReactNode }) {
  const t = useTranslations('adsManager');
  return (
    <div className="flex flex-col">
      <DashboardNavbar
        title={t('title')}
        trailing={
          <div className="flex items-center gap-1">
            <SettingsButton />
            <SupportButton />
            <NotificationBellButton />
            <MessageButton />
            <ThemeSwitch />
            <ProfileIconDropdown />
          </div>
        }
      />
      {children}
    </div>
  );
}

function KpiCard({
  label,
  value,
  icon: Icon,
}: {
  label: string;
  value: string;
  icon: React.ComponentType<{ className?: string }>;
}) {
  return (
    <div className="rounded-2xl border border-border/60 bg-card/40 p-4">
      <div className="mb-2 flex items-center gap-2 text-xs font-medium text-muted-foreground">
        <Icon className="h-3.5 w-3.5" />
        {label}
      </div>
      <p className="text-2xl font-semibold tracking-tight text-foreground">{value}</p>
    </div>
  );
}

function PerformanceInner() {
  const t = useTranslations('adsManager');
  const tCommon = useTranslations('common');
  const params = useParams<{ id: string }>();
  const searchParams = useSearchParams();
  const campaignId = params?.id ?? '';
  const initialScope = (searchParams?.get('scope') as 'campaign' | 'adSet' | 'ad') || 'campaign';
  const initialEntity = searchParams?.get('entityId') ?? null;

  const [scope, setScope] = useState<'campaign' | 'adSet' | 'ad'>(initialScope);
  const [entityId, setEntityId] = useState<string | null>(initialScope === 'campaign' ? null : initialEntity);
  const [days, setDays] = useState(14);

  const { data, isLoading, error } = useQuery({
    queryKey: ['ads-manager', 'performance', campaignId, scope, entityId, days],
    queryFn: () => fetchPerformance(campaignId, scope, entityId, days, t('failedLoadPerformance')),
    enabled: Boolean(campaignId) && (scope === 'campaign' || Boolean(entityId)),
  });

  const chartData = useMemo(() => data?.series ?? [], [data]);

  if (error) {
    return (
      <Shell>
        <div className="mx-auto max-w-5xl p-6">
          <p className="text-sm text-destructive">
            {error instanceof Error ? error.message : t('failedLoadPerformancePeriod')}
          </p>
        </div>
      </Shell>
    );
  }

  return (
    <Shell>
      <div className="mx-auto w-full max-w-5xl space-y-6 p-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <Link
              href={`/ads-manager/campaigns/${campaignId}`}
              className="mb-3 inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground">
              <ArrowLeft className="h-4 w-4" />
              {t('backToCampaign')}
            </Link>
            <div className="flex items-center gap-2">
              <BarChart3 className="h-6 w-6 text-primary" />
              <h1 className="text-2xl font-bold text-foreground">{data?.title ?? t('performance')}</h1>
            </div>
            <p className="mt-1 text-sm text-muted-foreground">{data?.subtitle ?? t('performanceSubtitle')}</p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            {[7, 14, 30].map((d) => (
              <AmanahChip key={d} selected={days === d} onClick={() => setDays(d)}>
                {t('daysShort', { days: d })}
              </AmanahChip>
            ))}
            <AmanahButton
              variant="outline"
              size="small"
              onClick={() => {
                const params = new URLSearchParams({
                  scope,
                  days: String(days),
                  format: 'csv',
                });
                if (entityId) params.set('entityId', entityId);
                window.location.href = `/api/ads-manager/campaigns/${campaignId}/performance?${params}`;
              }}>
              {t('exportCsv')}
            </AmanahButton>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 border-b border-border/50 pb-3">
          <AmanahChip
            selected={scope === 'campaign'}
            onClick={() => {
              setScope('campaign');
              setEntityId(null);
            }}>
            {t('reviewCampaign')}
          </AmanahChip>
          <AmanahSelect
            className="min-h-0 w-auto min-w-[160px] py-1.5 pe-9 text-sm"
            value={scope === 'adSet' ? entityId ?? '' : ''}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) return;
              setScope('adSet');
              setEntityId(id);
            }}>
            <option value="">{t('adSetEllipsis')}</option>
            {(data?.entities.adSets ?? []).map((s) => (
              <option key={s.id} value={s.id}>
                {s.name}
              </option>
            ))}
          </AmanahSelect>
          <AmanahSelect
            className="min-h-0 w-auto min-w-[160px] py-1.5 pe-9 text-sm"
            value={scope === 'ad' ? entityId ?? '' : ''}
            onChange={(e) => {
              const id = e.target.value;
              if (!id) return;
              setScope('ad');
              setEntityId(id);
            }}>
            <option value="">{t('adEllipsis')}</option>
            {(data?.entities.ads ?? []).map((a) => (
              <option key={a.id} value={a.id}>
                {a.name}
              </option>
            ))}
          </AmanahSelect>
        </div>

        {isLoading || !data ? (
          <p className="text-sm text-muted-foreground">{t('loadingPerformance')}</p>
        ) : (
          <>
            <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
              <KpiCard label={t('impressions')} value={data.totals.impressions.toLocaleString()} icon={Eye} />
              <KpiCard label={t('clicks')} value={data.totals.clicks.toLocaleString()} icon={MousePointerClick} />
              <KpiCard label={t('likes')} value={data.totals.likes.toLocaleString()} icon={Heart} />
              <KpiCard label={t('ctr')} value={`${data.totals.ctr}%`} icon={Percent} />
              <KpiCard
                label={t('filterSpend')}
                value={formatAdsMoney(data.totals.spend, data.currency || 'USD')}
                icon={BarChart3}
              />
            </div>

            <section className="rounded-2xl border border-border/60 bg-card/40 p-4">
              <h2 className="mb-4 text-sm font-semibold text-foreground">{t('resultsOverTime')}</h2>
              <ResponsiveContainer width="100%" height={300}>
                <AreaChart data={chartData} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
                  <defs>
                    <linearGradient id="impGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
                      <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} className="text-muted-foreground" />
                  <YAxis tick={{ fontSize: 11 }} allowDecimals={false} />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                    }}
                  />
                  <Legend />
                  <Area
                    type="monotone"
                    dataKey="impressions"
                    name={t('impressions')}
                    stroke="hsl(var(--primary))"
                    fill="url(#impGrad)"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="clicks"
                    name={t('clicks')}
                    stroke="hsl(142 70% 45%)"
                    fill="transparent"
                    strokeWidth={2}
                  />
                  <Area
                    type="monotone"
                    dataKey="likes"
                    name={t('likes')}
                    stroke="hsl(0 72% 55%)"
                    fill="transparent"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            </section>

            <section className="rounded-2xl border border-border/60 bg-card/40 p-4">
              <h2 className="mb-4 text-sm font-semibold text-foreground">{t('engagementRate')}</h2>
              <ResponsiveContainer width="100%" height={220}>
                <LineChart
                  data={chartData.map((p) => ({
                    ...p,
                    rate: p.impressions > 0 ? Number((((p.clicks + p.likes) / p.impressions) * 100).toFixed(2)) : 0,
                  }))}>
                  <CartesianGrid strokeDasharray="3 3" className="stroke-border/40" />
                  <XAxis dataKey="label" tick={{ fontSize: 11 }} />
                  <YAxis tick={{ fontSize: 11 }} unit="%" />
                  <Tooltip
                    contentStyle={{
                      background: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 8,
                    }}
                  />
                  <Line
                    type="monotone"
                    dataKey="rate"
                    name={t('engagementPercent')}
                    stroke="hsl(var(--primary))"
                    strokeWidth={2}
                    dot={false}
                  />
                </LineChart>
              </ResponsiveContainer>
            </section>

            {data.breakdown.length > 0 && (
              <section className="overflow-hidden rounded-2xl border border-border/60 bg-card/40">
                <div className="border-b border-border/50 px-4 py-3">
                  <h2 className="text-sm font-semibold text-foreground">
                    {scope === 'campaign' ? t('adSetsBreakdown') : t('adsBreakdown')}
                  </h2>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-sm">
                    <thead className="bg-muted/30 text-xs uppercase text-muted-foreground">
                      <tr>
                        <th className="px-4 py-2 font-medium">{tCommon('name')}</th>
                        <th className="px-4 py-2 font-medium">{t('impressions')}</th>
                        <th className="px-4 py-2 font-medium">{t('clicks')}</th>
                        <th className="px-4 py-2 font-medium">{t('likes')}</th>
                        <th className="px-4 py-2 font-medium">{t('ctr')}</th>
                        <th className="px-4 py-2 font-medium" />
                      </tr>
                    </thead>
                    <tbody>
                      {data.breakdown.map((row) => (
                        <tr key={row.id} className="border-t border-border/40">
                          <td className="px-4 py-2.5 font-medium text-foreground">{row.name}</td>
                          <td className="px-4 py-2.5">{row.impressions.toLocaleString()}</td>
                          <td className="px-4 py-2.5">{row.clicks.toLocaleString()}</td>
                          <td className="px-4 py-2.5">{row.likes.toLocaleString()}</td>
                          <td className="px-4 py-2.5">{row.ctr}%</td>
                          <td className="px-4 py-2.5 text-right">
                            <AmanahButton
                              variant="ghost"
                              size="small"
                              className="!min-h-0 !px-2 !py-1 text-xs"
                              onClick={() => {
                                setScope(row.type === 'adSet' ? 'adSet' : 'ad');
                                setEntityId(row.id);
                              }}>
                              {t('viewGraph')}
                            </AmanahButton>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </section>
            )}
          </>
        )}
      </div>
    </Shell>
  );
}

export default function CampaignPerformancePage() {
  const tCommon = useTranslations('common');
  return (
    <Suspense
      fallback={
        <Shell>
          <div className="p-6 text-sm text-muted-foreground">{tCommon('loading')}</div>
        </Shell>
      }>
      <PerformanceInner />
    </Suspense>
  );
}
