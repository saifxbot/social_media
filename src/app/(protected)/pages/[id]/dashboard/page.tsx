'use client';

import { useEffect, useState, useCallback } from 'react';
import { useParams, useRouter } from 'next/navigation';
import Link from 'next/link';
import {
  TrendingUp,
  Eye,
  Users,
  MessageCircle,
  PenSquare,
  Image,
  Calendar,
  Megaphone,
  CheckCircle,
  AlertTriangle,
  BarChart2,
  Bell,
  Settings,
  ArrowLeft,
  Shield,
  Activity,
  Clock,
  Lock,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useBusinessPageAnalytics } from '@/hooks/useBusinessPageAnalytics';
import { PageManageSidebar } from '@/components/pages/PageManageSidebar';
import { BusinessPagePostComposer } from '@/components/pages/BusinessPagePostComposer';
import { BusinessPageAIPostSuggestions } from '@/components/pages/BusinessPageAIPostSuggestions';
import { useBusinessPageCreatePost } from '@/hooks/useBusinessPageCreatePost';
import type { BusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import { AmanahBadge, AmanahButton } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPage = {
  id: string;
  name: string;
  category: string;
  status: string;
  rejectionReason?: string | null;
  logo: string | null;
  followersCount: number;
  viewsCount: number;
  _count: { posts: number; follows: number };
  owner: { id: string };
};

type PagePost = {
  id: number;
  content: string | null;
  visualMedia: { type: string; url: string }[];
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  visibility: BusinessPagePostVisibility;
};

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
  color,
}: {
  icon: React.ElementType;
  label: string;
  value: string | number;
  sub?: string;
  color?: string;
}) {
  return (
    <div className="rounded-2xl border border-border/50 bg-card/70 p-5 backdrop-blur-sm">
      <div className="mb-3 flex items-center justify-between">
        <p className="text-xs font-medium text-muted-foreground">{label}</p>
        <div className={`rounded-lg p-1.5 ${color ?? 'bg-primary/10'}`}>
          <Icon className={`h-4 w-4 ${color ? 'text-white' : 'text-primary'}`} />
        </div>
      </div>
      <p className="text-2xl font-bold text-foreground">{value}</p>
      {sub && <p className="mt-1 text-xs text-muted-foreground">{sub}</p>}
    </div>
  );
}

function SimpleBarChart({ data, labels }: { data: number[]; labels?: string[] }) {
  const max = Math.max(...data, 1);
  const days = labels ?? ['M', 'T', 'W', 'T', 'F', 'S', 'S'];
  return (
    <div className="flex h-20 items-end gap-1.5">
      {data.map((v, i) => (
        <div key={i} className="flex flex-1 flex-col items-center gap-1">
          <div
            className="w-full rounded-t-lg bg-primary/70 transition-all hover:bg-primary"
            style={{ height: `${(v / max) * 80}px` }}
          />
          <span className="text-[9px] text-muted-foreground">{days[i]}</span>
        </div>
      ))}
    </div>
  );
}

function clampHealthPct(value: number) {
  if (!Number.isFinite(value)) return 0;
  return Math.min(100, Math.max(0, Math.round(value)));
}

function HealthBar({ label, value }: { label: string; value: number }) {
  const pct = clampHealthPct(value);
  return (
    <div className="flex items-center gap-3">
      <span className="w-20 shrink-0 text-xs text-muted-foreground">{label}</span>
      <div
        className="relative h-2 min-w-0 flex-1 overflow-hidden rounded-full bg-border/30"
        role="meter"
        aria-label={label}
        aria-valuenow={pct}
        aria-valuemin={0}
        aria-valuemax={100}>
        <div className="absolute inset-y-0 left-0 rounded-full bg-green-500" style={{ width: `${pct}%` }} />
      </div>
      <span className="w-8 shrink-0 text-right text-xs font-medium tabular-nums text-foreground">{pct}%</span>
    </div>
  );
}

function HealthGauge({ value, ariaLabel }: { value: number; ariaLabel: string }) {
  const pct = clampHealthPct(value);
  const radius = 34;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - pct / 100);
  return (
    <div className="relative h-20 w-20 shrink-0" aria-label={ariaLabel}>
      <svg className="h-20 w-20 -rotate-90" viewBox="0 0 80 80" aria-hidden>
        <circle cx="40" cy="40" r={radius} fill="none" className="stroke-border/40" strokeWidth="8" />
        <circle
          cx="40"
          cy="40"
          r={radius}
          fill="none"
          className="stroke-primary"
          strokeWidth="8"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center">
        <span className="text-xl font-bold leading-none text-foreground">{pct}</span>
        <span className="mt-0.5 text-[9px] leading-none text-muted-foreground">/100</span>
      </div>
    </div>
  );
}

export default function PageDashboard() {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const { id } = useParams<{ id: string }>();
  const router = useRouter();
  const { data: session } = useSession();
  const [page, setPage] = useState<BusinessPage | null>(null);
  const [posts, setPosts] = useState<PagePost[]>([]);
  const [loading, setLoading] = useState(true);
  const { launchCreateBusinessPagePost } = useBusinessPageCreatePost();

  const isOwnerCheck = Boolean(session?.user?.id);
  const {
    data: analytics,
    isLoading: analyticsLoading,
    refetch: refetchAnalytics,
  } = useBusinessPageAnalytics(id, isOwnerCheck);

  const fetchAll = useCallback(async () => {
    const [pageRes, postsRes] = await Promise.all([
      fetch(`/api/business-pages/${id}`),
      fetch(`/api/business-pages/${id}/posts`),
    ]);
    if (pageRes.ok) setPage((await pageRes.json()).page);
    if (postsRes.ok) setPosts((await postsRes.json()).posts);
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchAll();
  }, [fetchAll]);

  const handlePostCreated = useCallback(() => {
    fetchAll();
    refetchAnalytics();
  }, [fetchAll, refetchAnalytics]);

  const openComposer = useCallback(() => {
    if (!page) return;
    launchCreateBusinessPagePost({
      pageId: page.id,
      pageName: page.name,
      pageLogo: page.logo,
      onSuccess: handlePostCreated,
    });
  }, [handlePostCreated, launchCreateBusinessPagePost, page]);

  if (loading) {
    return (
      <div className="p-6">
        <div className="animate-pulse space-y-4">
          <div className="h-8 w-48 rounded-xl bg-card/60" />
          <div className="grid gap-4 sm:grid-cols-4">
            {[...Array(4)].map((_, i) => (
              <div key={i} className="h-28 rounded-2xl bg-card/60" />
            ))}
          </div>
        </div>
      </div>
    );
  }

  if (!page) return <div className="p-6 text-muted-foreground">{t('pageNotFoundPeriod')}</div>;

  const isOwner = session?.user?.id === page.owner?.id;
  if (!isOwner) {
    router.push(`/pages/${id}`);
    return null;
  }

  const isPending = page.status === 'PENDING';
  const isApproved = page.status === 'APPROVED';
  const isBlocked = page.status === 'BLOCKED';
  const initials = page.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();

  const followerData = analytics?.followerGrowth ?? [0, 0, 0, 0, 0, 0, 0];
  const followerLabels = analytics?.followerGrowthLabels;
  const healthScores = analytics?.healthScore ?? { content: 0, engagement: 0, profile: 0, overall: 0 };
  const contentHealth = clampHealthPct(healthScores.content);
  const engagementHealth = clampHealthPct(healthScores.engagement);
  const profileHealth = clampHealthPct(healthScores.profile);
  const overallHealth = Math.round((contentHealth + engagementHealth + profileHealth) / 3);
  const messageBadge =
    analytics?.messages.value.includes('unread') && !analytics.messages.value.startsWith('0')
      ? parseInt(analytics.messages.value, 10) || 0
      : 0;

  return (
    <div className="flex min-h-screen bg-background">
      <PageManageSidebar
        page={{ id: page.id, name: page.name, logo: page.logo, status: page.status }}
        activeItem="dashboard"
        messageBadge={messageBadge}
      />

      {/* Main content */}
      <div className="flex-1 overflow-auto">
        <div className="p-6">
          {/* Top bar */}
          <div className="mb-6 flex items-center justify-between">
            <div>
              <h1 className="text-xl font-bold text-foreground">{t('dashboardOverview')}</h1>
              <p className="text-xs text-muted-foreground">
                {page.status === 'APPROVED'
                  ? analytics?.source === 'clickhouse'
                    ? t('metricsClickhouse')
                    : t('metricsDatabase')
                  : t('awaitingApproval')}
              </p>
            </div>
            <div className="flex items-center gap-2">
              {isApproved && (
                <AmanahButton onClick={openComposer} leadingIcon={<PenSquare className="h-4 w-4" />}>
                  {t('createPost')}
                </AmanahButton>
              )}
            </div>
          </div>

          {/* Pending banner */}
          {isPending && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-amber-500/30 bg-amber-500/10 p-4 text-sm text-amber-500">
              <AlertTriangle className="h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">{t('pageUnderReview')}</p>
                <p className="text-xs text-amber-500/80">{t('pageUnderReviewDescription')}</p>
              </div>
            </div>
          )}

          {isBlocked && (
            <div className="mb-5 flex items-center gap-3 rounded-2xl border border-orange-500/30 bg-orange-500/10 p-4 text-sm text-orange-500">
              <AlertTriangle className="h-5 w-5 flex-shrink-0" />
              <div>
                <p className="font-semibold">{t('pageBlockedBanner')}</p>
                <p className="text-xs text-orange-500/80">
                  {t('pageBlockedHidden')}{' '}
                  {page.rejectionReason ? `${t('reason')} ${page.rejectionReason}` : t('contactSupportMore')}
                </p>
              </div>
            </div>
          )}

          {/* Stats */}
          <div className="mb-6 grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
            <StatCard
              icon={Users}
              label={t('totalFollowers')}
              value={analyticsLoading ? '…' : (analytics?.totalFollowers.value ?? page._count.follows).toLocaleString()}
              sub={analytics?.totalFollowers.deltaLabel ?? '—'}
              color="bg-blue-500/20"
            />
            <StatCard
              icon={Eye}
              label={t('pageViews')}
              value={analyticsLoading ? '…' : (analytics?.pageViews.value ?? page.viewsCount).toLocaleString()}
              sub={analytics?.pageViews.deltaLabel ?? '—'}
              color="bg-teal-500/20"
            />
            <StatCard
              icon={TrendingUp}
              label={t('postReach')}
              value={analyticsLoading ? '…' : (analytics?.postReach.value ?? 0).toLocaleString()}
              sub={analytics?.postReach.deltaLabel ?? '—'}
              color="bg-green-500/20"
            />
            <StatCard
              icon={MessageCircle}
              label={t('messages')}
              value={analyticsLoading ? '…' : isApproved ? analytics?.messages.value ?? t('unreadZero') : '—'}
              sub={isApproved ? analytics?.messages.sub ?? t('noNewMessages') : t('approveFirst')}
              color="bg-orange-500/20"
            />
          </div>

          <div className="grid gap-5 xl:grid-cols-3">
            {/* Recent Posts + Quick actions */}
            <div className="space-y-5 xl:col-span-2">
              {/* Recent posts performance */}
              <div className="rounded-2xl border border-border/50 bg-card/70 p-5">
                <div className="mb-4 flex items-center justify-between">
                  <h3 className="font-semibold text-foreground">{t('recentPostsPerformance')}</h3>
                  <AmanahButton
                    variant="ghost"
                    size="small"
                    className="!min-h-0 !px-0 !py-0 !text-xs !text-primary hover:!underline">
                    {tCommon('viewAll')}
                  </AmanahButton>
                </div>
                {posts.length === 0 ? (
                  <p className="py-6 text-center text-sm text-muted-foreground">{t('noPostsYet')}</p>
                ) : (
                  <div className="space-y-3">
                    {(analytics?.postPerformance?.length
                      ? analytics.postPerformance
                      : posts.slice(0, 3).map((p) => ({
                          id: p.id,
                          content: p.content,
                          createdAt: p.createdAt,
                          visibility: p.visibility,
                          reach: p.likesCount * 3 + p.commentsCount * 5,
                          likes: p.likesCount,
                          comments: p.commentsCount,
                        }))
                    ).map((post) => (
                      <div
                        key={post.id}
                        className="flex items-center justify-between rounded-xl border border-border/40 bg-background/40 p-3">
                        <div className="min-w-0 flex-1">
                          <div className="mb-1 flex items-center gap-2">
                            <p className="truncate text-sm text-foreground">{post.content || t('postFallback')}</p>
                            {post.visibility === 'PRIVATE' && (
                              <AmanahBadge variant="neutral" className="inline-flex shrink-0 items-center gap-1">
                                <Lock className="h-3 w-3" />
                                {tCommon('private')}
                              </AmanahBadge>
                            )}
                          </div>
                          <p className="text-xs text-muted-foreground">
                            {new Date(post.createdAt).toLocaleDateString()}
                          </p>
                        </div>
                        <div className="ml-3 flex items-center gap-3 text-xs text-muted-foreground">
                          <span className="hidden sm:inline">
                            {t('reachLabel', { count: post.reach?.toLocaleString?.() ?? post.reach })}
                          </span>
                          <span>❤️ {post.likes}</span>
                          <span>💬 {post.comments}</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Create Post panel */}
              {isApproved && (
                <div id="page-post-composer" className="space-y-4">
                  <BusinessPageAIPostSuggestions
                    pageId={page.id}
                    pageName={page.name}
                    pageLogo={page.logo}
                    pageCategory={page.category}
                    onPostCreated={handlePostCreated}
                  />
                  <BusinessPagePostComposer
                    pageId={page.id}
                    pageName={page.name}
                    pageLogo={page.logo}
                    onPostCreated={handlePostCreated}
                  />
                </div>
              )}

              {/* Quick actions */}
              <div className="grid grid-cols-3 gap-3">
                {[
                  { Icon: PenSquare, label: t('createPost'), action: openComposer, disabled: !isApproved },
                  {
                    Icon: Image,
                    label: t('uploadPhoto'),
                    action: () =>
                      launchCreateBusinessPagePost({
                        pageId: page.id,
                        pageName: page.name,
                        pageLogo: page.logo,
                        autoOpenUpload: true,
                        onSuccess: handlePostCreated,
                      }),
                    disabled: !isApproved,
                  },
                  { Icon: Megaphone, label: t('createPromotion'), action: undefined, disabled: true },
                ].map(({ Icon, label, action, disabled }) => (
                  <button
                    key={label}
                    type="button"
                    onClick={disabled ? undefined : action}
                    disabled={disabled}
                    title={disabled ? tCommon('comingSoon') : undefined}
                    className={`flex flex-col items-center gap-2 rounded-2xl border border-border/50 bg-card/60 py-4 text-xs transition ${
                      disabled
                        ? 'cursor-not-allowed text-muted-foreground/60 opacity-50'
                        : 'text-muted-foreground hover:border-primary/30 hover:bg-primary/5 hover:text-primary'
                    }`}>
                    <Icon className="h-5 w-5" />
                    <span className="text-center leading-tight">{label}</span>
                    {disabled && <span className="text-[10px] text-muted-foreground/70">{tCommon('comingSoon')}</span>}
                  </button>
                ))}
              </div>
            </div>

            {/* Right column: charts, AI moderation, health */}
            <div className="space-y-5">
              {/* Followers Growth chart */}
              <div className="rounded-2xl border border-border/50 bg-card/70 p-5">
                <h3 className="mb-4 font-semibold text-foreground">{t('followersGrowth')}</h3>
                <SimpleBarChart data={followerData} labels={followerLabels} />
              </div>

              {/* AI Content Moderation */}
              <div className="rounded-2xl border border-border/50 bg-card/70 p-5">
                <div className="mb-3 flex items-center justify-between">
                  <h3 className="font-semibold text-foreground">{t('aiContentModeration')}</h3>
                  <AmanahBadge variant="success" className="inline-flex items-center gap-1">
                    <Activity className="h-3 w-3" />
                    {t('moderationActive')}
                  </AmanahBadge>
                </div>
                <p className="mb-3 text-xs text-muted-foreground">
                  {t('postsReviewedLast30Days', { count: analytics?.moderation.approved ?? posts.length })}
                </p>
                <div className="space-y-2">
                  <div className="flex items-center justify-between rounded-xl bg-green-500/10 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <CheckCircle className="h-4 w-4 text-green-500" />
                      <span className="text-xs text-muted-foreground">{t('approvedAutomatically')}</span>
                    </div>
                    <span className="text-sm font-semibold text-green-500">
                      {analytics?.moderation.approved ?? Math.max(0, posts.length)}
                    </span>
                  </div>
                  <div className="flex items-center justify-between rounded-xl bg-amber-500/10 px-3 py-2">
                    <div className="flex items-center gap-2">
                      <AlertTriangle className="h-4 w-4 text-amber-500" />
                      <span className="text-xs text-muted-foreground">{t('flaggedForReview')}</span>
                    </div>
                    <span className="text-sm font-semibold text-amber-500">{analytics?.moderation.flagged ?? 0}</span>
                  </div>
                </div>
                <p className="mt-3 text-xs text-muted-foreground">
                  {t('complianceRateText', { rate: analytics?.moderation.complianceRate ?? 98 })}
                </p>
              </div>

              {/* Page Health Score */}
              <div className="rounded-2xl border border-border/50 bg-card/70 p-5">
                <h3 className="mb-4 font-semibold text-foreground">{t('pageHealthScore')}</h3>
                <div className="mb-4 flex items-center gap-4">
                  <HealthGauge value={overallHealth} ariaLabel={t('pageHealthAria', { pct: overallHealth })} />
                  <div className="min-w-0 flex-1 space-y-2">
                    {(
                      [
                        [t('contentHealth'), contentHealth],
                        [t('engagementHealth'), engagementHealth],
                        [t('profileHealth'), profileHealth],
                      ] as const
                    ).map(([label, value]) => (
                      <HealthBar key={label} label={label} value={value} />
                    ))}
                  </div>
                </div>
              </div>
            </div>
          </div>

          {/* Upcoming Content Schedule */}
          {/* <div className="mt-5 rounded-2xl border border-border/50 bg-card/70 p-5">
            <div className="mb-4 flex items-center justify-between">
              <div>
                <h3 className="font-semibold text-foreground">Upcoming Content Schedule</h3>
                <p className="text-xs text-muted-foreground">Next 7 days</p>
              </div>
              <button className="flex items-center gap-1 text-xs font-medium text-primary hover:underline">
                <Calendar className="h-3.5 w-3.5" />
                Open Planner
              </button>
            </div>
            <div className="grid gap-3 sm:grid-cols-3">
              {[
                {
                  day: 'TOMORROW',
                  time: '10:00 AM',
                  title: 'New Content Post',
                  type: 'Image Post',
                  status: 'SCHEDULED',
                  color: 'bg-primary',
                },
                {
                  day: 'FRIDAY',
                  time: '2:00 PM',
                  title: 'Jummah Mubarak Greeting',
                  type: 'Text & Image',
                  status: 'SCHEDULED',
                  color: 'bg-primary',
                },
                {
                  day: 'SATURDAY',
                  time: '11:30 AM',
                  title: 'Weekend Special Offer',
                  type: 'Promotion',
                  status: 'DRAFT',
                  color: 'bg-muted-foreground',
                },
              ].map((item) => (
                <div
                  key={item.day}
                  className="flex flex-col gap-2 rounded-xl border border-border/40 bg-background/40 p-3"
                >
                  <div className="flex items-center justify-between">
                    <span className="text-[10px] font-semibold uppercase tracking-wider text-muted-foreground">
                      {item.day}
                    </span>
                    <span
                      className={`rounded-full px-2 py-0.5 text-[10px] font-semibold uppercase ${
                        item.status === 'SCHEDULED'
                          ? 'bg-primary/15 text-primary'
                          : 'bg-muted-foreground/15 text-muted-foreground'
                      }`}
                    >
                      {item.status}
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5 text-xs text-muted-foreground">
                    <Clock className="h-3 w-3" />
                    {item.time}
                  </div>
                  <p className="text-sm font-medium text-foreground">{item.title}</p>
                  <div className="flex items-center gap-1.5">
                    <span className={`h-2 w-2 rounded-full ${item.color}`} />
                    <span className="text-xs text-muted-foreground">{item.type}</span>
                  </div>
                </div>
              ))}
            </div>
          </div> */}
        </div>
      </div>
    </div>
  );
}
