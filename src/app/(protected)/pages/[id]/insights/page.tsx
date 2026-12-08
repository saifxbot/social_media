'use client';

import { useEffect, useState, useCallback, useMemo } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Eye,
  Users,
  MessageCircle,
  Heart,
  TrendingUp,
  TrendingDown,
  ChevronDown,
  Image as ImageIcon,
  Video,
  FileText,
  ArrowLeft,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { PageManageSidebar } from '@/components/pages/PageManageSidebar';
import { InsightsOverviewPanel } from '@/components/pages/insights/InsightsOverviewPanel';
import { InsightsEngagementPanel } from '@/components/pages/insights/InsightsEngagementPanel';
import { useBusinessPageInsights } from '@/hooks/useBusinessPageInsights';
import type { InsightsNavSection } from '@/lib/analytics/business-page-insights';
import {
  getApiTabForViewsTab,
  parseInsightsViewsTab,
  type InsightsViewsTabId,
} from '@/lib/analytics/insights-content-tabs';
import { parseInsightsPeriod, type InsightsPeriodParam } from '@/lib/analytics/insights-period';
import { AmanahButton, AmanahChip, AmanahNavItem, AmanahSkeleton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPage = {
  id: string;
  name: string;
  status: string;
  logo: string | null;
  owner: { id: string };
};

const INSIGHT_SECTIONS: {
  id: InsightsNavSection;
  labelKey: 'insightsViews' | 'insightsEngagement' | 'insightsAudience' | 'insightsCommunity';
  descriptionKey:
    | 'insightsViewsDescription'
    | 'insightsEngagementDescription'
    | 'insightsAudienceDescription'
    | 'insightsCommunityDescription';
  icon: React.ElementType;
}[] = [
  { id: 'views', labelKey: 'insightsViews', descriptionKey: 'insightsViewsDescription', icon: Eye },
  { id: 'engagement', labelKey: 'insightsEngagement', descriptionKey: 'insightsEngagementDescription', icon: Heart },
  { id: 'audience', labelKey: 'insightsAudience', descriptionKey: 'insightsAudienceDescription', icon: Users },
  {
    id: 'community',
    labelKey: 'insightsCommunity',
    descriptionKey: 'insightsCommunityDescription',
    icon: MessageCircle,
  },
];

function DeltaBadge({ delta }: { delta: number }) {
  const positive = delta >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;
  return (
    <span
      className={`inline-flex items-center gap-1 text-sm font-medium ${positive ? 'text-green-500' : 'text-red-400'}`}>
      <Icon className="h-3.5 w-3.5" />
      {positive ? '+' : ''}
      {delta}%
    </span>
  );
}

function DonutChart({ followersPct }: { followersPct: number }) {
  const r = 40;
  const c = 2 * Math.PI * r;
  const followerLen = (followersPct / 100) * c;
  return (
    <svg viewBox="0 0 100 100" className="mx-auto h-28 w-28">
      <circle cx="50" cy="50" r={r} fill="none" stroke="hsl(var(--muted))" strokeWidth="12" />
      <circle
        cx="50"
        cy="50"
        r={r}
        fill="none"
        stroke="hsl(var(--primary))"
        strokeWidth="12"
        strokeDasharray={`${followerLen} ${c - followerLen}`}
        strokeLinecap="round"
        transform="rotate(-90 50 50)"
      />
      <text x="50" y="54" textAnchor="middle" className="fill-foreground text-[11px] font-bold">
        {followersPct}%
      </text>
    </svg>
  );
}

export default function PageInsightsPage() {
  const t = useTranslations('pages');
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const [page, setPage] = useState<BusinessPage | null>(null);
  const [loading, setLoading] = useState(true);

  const section = (searchParams.get('section') as InsightsNavSection) || 'views';
  const period = parseInsightsPeriod(searchParams.get('period'));
  const viewsTab = parseInsightsViewsTab(searchParams.get('tab'));
  const apiTab = getApiTabForViewsTab(viewsTab);

  const { data: insights, isLoading: insightsLoading } = useBusinessPageInsights(id, apiTab, period, Boolean(page));

  const fetchPage = useCallback(async () => {
    const res = await fetch(`/api/business-pages/${id}`);
    if (res.ok) setPage((await res.json()).page);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  const setSection = (s: InsightsNavSection) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('section', s);
    router.push(`/pages/${id}/insights?${params.toString()}`);
  };

  const setPeriod = (p: InsightsPeriodParam) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('period', p);
    router.push(`/pages/${id}/insights?${params.toString()}`);
  };

  const setViewsTab = (tab: InsightsViewsTabId) => {
    const params = new URLSearchParams(searchParams.toString());
    params.set('tab', tab);
    router.push(`/pages/${id}/insights?${params.toString()}`);
  };

  const activeSectionMeta = useMemo(
    () => INSIGHT_SECTIONS.find((s) => s.id === section) ?? INSIGHT_SECTIONS[0],
    [section],
  );

  if (loading) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-background">
        <div className="h-8 w-48 animate-pulse rounded-xl bg-card/60" />
      </div>
    );
  }

  if (!page) {
    return <div className="p-6 text-muted-foreground">{t('pageNotFoundPeriod')}</div>;
  }

  const isOwner = session?.user?.id === page.owner?.id;
  if (!isOwner) {
    router.push(`/pages/${id}`);
    return null;
  }

  return (
    <div className="flex min-h-screen bg-background">
      <PageManageSidebar page={page} activeItem="insights" />

      <div className="flex flex-1 flex-col">
        {/* Header */}
        <div className="border-b border-border/40 bg-card/30 px-4 py-3 sm:px-6">
          <div className="flex items-center gap-3">
            <Link
              href={`/pages/${id}/dashboard`}
              className="rounded-lg p-1.5 text-muted-foreground hover:bg-accent/50 lg:hidden">
              <ArrowLeft className="h-5 w-5" />
            </Link>
            <div>
              <p className="text-xs text-muted-foreground">{t('professionalDashboard')}</p>
              <h1 className="text-lg font-bold text-foreground">{t('navInsights')}</h1>
            </div>
          </div>
        </div>

        <div className="flex flex-1">
          {/* Insights section nav — Facebook-style, adapted for Amanah */}
          <div className="hidden w-44 shrink-0 border-r border-border/30 p-3 xl:block">
            {INSIGHT_SECTIONS.map(({ id: sid, labelKey, icon: Icon }) => (
              <AmanahNavItem
                key={sid}
                active={section === sid}
                onClick={() => setSection(sid)}
                icon={
                  <span
                    className={`flex h-8 w-8 items-center justify-center rounded-full ${
                      section === sid ? 'bg-primary/15 text-primary' : 'bg-muted/50'
                    }`}>
                    <Icon className="h-4 w-4" />
                  </span>
                }
                className="mb-1 !h-auto">
                {t(labelKey)}
              </AmanahNavItem>
            ))}
            <Link href={`/pages/${id}?compose=1`}>
              <AmanahButton
                fullWidth
                size="small"
                trailingIcon={<ChevronDown className="h-4 w-4 shrink-0" aria-hidden="true" />}
                className="mt-4 h-9 gap-2 whitespace-nowrap px-3 py-0">
                {t('createAPost')}
              </AmanahButton>
            </Link>
          </div>

          {/* Main insights content */}
          <div className="flex-1 overflow-y-auto p-4 sm:p-6">
            <p className="mb-4 text-sm text-muted-foreground">{t(activeSectionMeta.descriptionKey)}</p>

            {/* Mobile section picker */}
            <div className="mb-4 flex gap-2 overflow-x-auto xl:hidden">
              {INSIGHT_SECTIONS.map(({ id: sid, labelKey }) => (
                <AmanahChip
                  key={sid}
                  selected={section === sid}
                  onClick={() => setSection(sid)}
                  className="!text-xs font-semibold">
                  {t(labelKey)}
                </AmanahChip>
              ))}
            </div>

            {section === 'views' && (
              <>
                {insightsLoading ? (
                  <AmanahSkeleton className="h-64" />
                ) : insights ? (
                  <>
                    <div className="mb-4">
                      <InsightsOverviewPanel
                        insights={insights}
                        period={period}
                        onPeriodChange={setPeriod}
                        contentTab={viewsTab}
                        onContentTabChange={setViewsTab}
                      />
                    </div>

                    {/* Breakdown row */}
                    <div className="mb-4 grid gap-4 lg:grid-cols-2">
                      <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                        <h3 className="mb-4 font-semibold text-foreground">
                          {viewsTab === 'page' ? t('pageVisitBreakdown') : t('viewsByContentType')}
                        </h3>
                        <div className="space-y-3">
                          {insights.contentTypeBreakdown.map((item) => (
                            <div key={item.type}>
                              <div className="mb-1 flex justify-between text-sm">
                                <span className="text-muted-foreground">{item.label}</span>
                                <span className="font-medium text-foreground">{item.pct}%</span>
                              </div>
                              <div className="h-2 overflow-hidden rounded-full bg-muted/50">
                                <div className="h-full rounded-full bg-primary/80" style={{ width: `${item.pct}%` }} />
                              </div>
                            </div>
                          ))}
                        </div>
                      </div>

                      <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                        <h3 className="mb-2 font-semibold text-foreground">{t('viewsByFollowersVsNon')}</h3>
                        <DonutChart followersPct={insights.audienceSplit.followersPct} />
                        <div className="mt-2 flex justify-center gap-4 text-xs">
                          <span className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-primary" />
                            {t('followersPctLabel', { pct: insights.audienceSplit.followersPct })}
                          </span>
                          <span className="flex items-center gap-1.5">
                            <span className="h-2.5 w-2.5 rounded-full bg-muted" />
                            {t('nonFollowersPctLabel', { pct: 100 - insights.audienceSplit.followersPct })}
                          </span>
                        </div>
                      </div>
                    </div>

                    {/* Most viewed posts — post views only */}
                    {viewsTab !== 'page' && (
                      <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                        <h3 className="mb-4 font-semibold text-foreground">{t('mostViewedPosts')}</h3>
                        {insights.mostViewedPosts.length === 0 ? (
                          <p className="py-8 text-center text-sm text-muted-foreground">{t('notEnoughViewsData')}</p>
                        ) : (
                          <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {insights.mostViewedPosts.map((post) => (
                              <div
                                key={post.id}
                                className="overflow-hidden rounded-xl border border-border/40 bg-background/40">
                                <div className="relative aspect-video bg-muted/30">
                                  {post.image ? (
                                    <img src={post.image} alt="" className="h-full w-full object-cover" />
                                  ) : post.video ? (
                                    <video src={post.video} className="h-full w-full object-cover" muted />
                                  ) : (
                                    <div className="flex h-full items-center justify-center p-4">
                                      <FileText className="h-8 w-8 text-muted-foreground/40" />
                                    </div>
                                  )}
                                  <span className="absolute bottom-2 left-2 rounded-md bg-black/60 px-1.5 py-0.5 text-[10px] text-white">
                                    {post.mediaType === 'photo' && <ImageIcon className="inline h-3 w-3" />}
                                    {post.mediaType === 'video' && <Video className="inline h-3 w-3" />}
                                    {post.mediaType === 'text' && <FileText className="inline h-3 w-3" />}
                                  </span>
                                </div>
                                <div className="p-3">
                                  <p className="line-clamp-2 text-xs text-muted-foreground">{post.content || t('postFallback')}</p>
                                  <p className="mt-1 text-[10px] text-muted-foreground">
                                    {new Date(post.createdAt).toLocaleDateString('en-GB', {
                                      day: 'numeric',
                                      month: 'long',
                                      hour: '2-digit',
                                      minute: '2-digit',
                                    })}
                                  </p>
                                  <p className="mt-1 text-sm font-semibold text-foreground">
                                    {t('viewsCountLabel', { count: post.views.toLocaleString() })}
                                  </p>
                                </div>
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    )}
                  </>
                ) : null}
              </>
            )}

            {section === 'engagement' && (
              <>
                {insightsLoading ? (
                  <AmanahSkeleton className="h-64" />
                ) : insights ? (
                  <InsightsEngagementPanel insights={insights} period={period} onPeriodChange={setPeriod} />
                ) : null}
              </>
            )}

            {section === 'audience' && insights && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                  <h3 className="mb-4 font-semibold text-foreground">{t('followerGrowth')}</h3>
                  <div className="grid gap-4 sm:grid-cols-2">
                    <div>
                      <p className="text-3xl font-bold text-foreground">{insights.summary.newFollowers.value}</p>
                      <p className="text-sm text-muted-foreground">{t('netFollowsThisWeek')}</p>
                      <DeltaBadge delta={insights.summary.newFollowers.delta} />
                    </div>
                    <div>
                      <DonutChart followersPct={insights.audienceSplit.followersPct} />
                    </div>
                  </div>
                </div>
                <p className="text-sm text-muted-foreground">{t('audiencePrivacyNote')}</p>
              </div>
            )}

            {section === 'community' && insights && (
              <div className="space-y-4">
                <div className="rounded-2xl border border-primary/20 bg-primary/5 p-5">
                  <h3 className="mb-2 font-semibold text-foreground">{t('communityImpactNotEarnings')}</h3>
                  <p className="text-sm text-muted-foreground">{t('communityImpactDescription')}</p>
                </div>
                <div className="grid gap-4 sm:grid-cols-2">
                  <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                    <Users className="mb-2 h-5 w-5 text-primary" />
                    <p className="text-2xl font-bold text-foreground">{insights.summary.newFollowers.value}</p>
                    <p className="text-sm text-muted-foreground">{t('netNewCommunityMembers')}</p>
                  </div>
                  <div className="rounded-2xl border border-border/50 bg-card/60 p-5">
                    <MessageCircle className="mb-2 h-5 w-5 text-primary" />
                    <p className="text-2xl font-bold text-foreground">{insights.engagementBreakdown.messages}</p>
                    <p className="text-sm text-muted-foreground">{t('messagesThisPeriod')}</p>
                  </div>
                </div>
              </div>
            )}
          </div>
        </div>
      </div>
    </div>
  );
}
