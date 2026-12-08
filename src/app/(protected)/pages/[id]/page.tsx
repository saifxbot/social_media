'use client';

import { useEffect, useState, useCallback, useMemo, useRef, type MouseEvent } from 'react';
import { useParams, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import {
  Check,
  CheckCircle,
  MapPin,
  Phone,
  Clock,
  MessageCircle,
  Users,
  BarChart2,
  Shield,
  ChevronDown,
  Mail,
  Star,
  Briefcase,
  SlidersHorizontal,
  Play,
  Pencil,
} from 'lucide-react';
import { useSession } from 'next-auth/react';
import { trackConfirmedAction } from '@/lib/event-tracker';
import type { VisualMediaType } from '@prisma/client';
import { useBusinessPageTracking } from '@/hooks/useBusinessPageTracking';
import { useVisualMediaModal } from '@/hooks/useVisualMediaModal';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  NotificationBellButton,
  MessageButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { useOptionalMessaging } from '@/contexts/MessagingContext';
import { useToast } from '@/hooks/useToast';
import type { BusinessPagePostVisibility } from '@/lib/businessPagePostVisibility';
import { BusinessPagePostComposer } from '@/components/pages/BusinessPagePostComposer';
import { BusinessPageAIPostSuggestions } from '@/components/pages/BusinessPageAIPostSuggestions';
import { BusinessPagePostCard } from '@/components/pages/BusinessPagePostCard';
import { BusinessPageCoverPhotoEditor } from '@/components/pages/BusinessPageCoverPhotoEditor';
import { BusinessPageLogoEditor } from '@/components/pages/BusinessPageLogoEditor';
import { BusinessPagePostFiltersDialog } from '@/components/pages/BusinessPagePostFiltersDialog';
import { BusinessPageMoreMenu } from '@/components/pages/BusinessPageMoreMenu';
import { BusinessPageNotifyMenu } from '@/components/pages/BusinessPageNotifyMenu';
import { BusinessPageAboutSection } from '@/components/pages/BusinessPageAboutSection';
import { BusinessPageFollowersList } from '@/components/pages/BusinessPageFollowersList';
import { BusinessPageTabNav, type PageTab } from '@/components/pages/BusinessPageTabNav';
import { useBusinessPageCreatePost } from '@/hooks/useBusinessPageCreatePost';
import {
  applyBusinessPagePostFilters,
  EMPTY_BUSINESS_PAGE_POST_FILTER,
  formatBusinessPagePostFilterLabel,
  isBusinessPagePostFilterActive,
  type BusinessPagePostFilter,
} from '@/lib/businessPage/postFilters';
import { postHasMention } from '@/lib/businessPage/postMentions';
import { formatBusinessPageName } from '@/lib/validations/businessPage';
import { translateBusinessPageCategory } from '@/lib/businessPage/categories';
import { AmanahAvatar, AmanahButton, AmanahImage } from '@/components/shared/amanah';
import { useTranslations } from 'next-intl';

type BusinessPage = {
  id: string;
  name: string;
  category: string;
  about: string | null;
  bio: string | null;
  logo: string | null;
  coverPhoto: string | null;
  status: string;
  address: string | null;
  location: string | null;
  phone: string | null;
  website: string | null;
  openHours: string | null;
  actionButton: string | null;
  actionDestination: string | null;
  halalCertified: boolean;
  halalCertificateNo: string | null;
  halalValidUntil: string | null;
  ourValues: string[];
  followersCount: number;
  createdAt: string;
  owner: { id: string; name: string | null; username: string | null; profilePhoto: string | null };
  _count: { posts: number; follows: number };
  posts: PagePost[];
  isFollowing?: boolean;
};

type PagePost = {
  id: number;
  content: string | null;
  visualMedia: { type: string; url: string }[];
  createdAt: string;
  likesCount: number;
  commentsCount: number;
  isLiked: boolean;
  visibility: BusinessPagePostVisibility;
};

function InfoCard({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <div className="overflow-hidden rounded-lg border border-border/50 bg-card/60 shadow-sm">
      <div className="border-b border-border/40 px-4 py-3">
        <h3 className="text-base font-bold text-foreground">{title}</h3>
      </div>
      <div className="px-4 py-3">{children}</div>
    </div>
  );
}

export default function BusinessPageDetailPage() {
  const t = useTranslations('pages');
  const tCommon = useTranslations('common');
  const { showToast } = useToast();
  const id = useParams<{ id: string }>()?.id ?? '';
  const router = useRouter();
  const searchParams = useSearchParams();
  const { data: session } = useSession();
  const { launchCreateBusinessPagePost } = useBusinessPageCreatePost();
  const [page, setPage] = useState<BusinessPage | null>(null);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState<PageTab>('All');
  const [following, setFollowing] = useState(false);
  const [followLoading, setFollowLoading] = useState(false);
  const messaging = useOptionalMessaging();
  const [isOpeningChat, setIsOpeningChat] = useState(false);
  const composeOpenedRef = useRef(false);
  const [postFiltersOpen, setPostFiltersOpen] = useState(false);
  const [postFilter, setPostFilter] = useState<BusinessPagePostFilter>(EMPTY_BUSINESS_PAGE_POST_FILTER);

  const fetchPage = useCallback(async () => {
    const [pageRes, postsRes] = await Promise.all([
      fetch(`/api/business-pages/${id}`),
      fetch(`/api/business-pages/${id}/posts?limit=100`),
    ]);

    if (pageRes.ok) {
      const data = await pageRes.json();
      let posts = data.page.posts ?? [];

      if (postsRes.ok) {
        const postsData = await postsRes.json();
        posts = postsData.posts ?? posts;
      }

      setPage({ ...data.page, posts });
      setFollowing(Boolean(data.page.isFollowing));
    }
    setLoading(false);
  }, [id]);

  useEffect(() => {
    fetchPage();
  }, [fetchPage]);

  useEffect(() => {
    composeOpenedRef.current = false;
  }, [id]);

  useEffect(() => {
    if (searchParams?.get('compose') !== '1' || !page || page.status !== 'APPROVED') return;
    if (session?.user?.id !== page.owner?.id) return;
    if (composeOpenedRef.current) return;

    composeOpenedRef.current = true;
    router.replace(`/pages/${id}`, { scroll: false });

    launchCreateBusinessPagePost({
      pageId: page.id,
      pageName: page.name,
      pageLogo: page.logo,
      onSuccess: fetchPage,
    });
  }, [searchParams, page, session?.user?.id, launchCreateBusinessPagePost, fetchPage, router, id]);

  useBusinessPageTracking({
    pageId: id,
    pageName: page?.name ?? '',
    pageStatus: page?.status ?? 'PENDING',
    ownerId: page?.owner?.id ?? '',
    userId: session?.user?.id,
    isFollowing: following,
  });

  const postTracking = useMemo(
    () =>
      page
        ? {
            pageId: page.id,
            pageStatus: page.status,
            ownerId: page.owner.id,
            userId: session?.user?.id,
            isFollowing: following,
          }
        : undefined,
    [page, session?.user?.id, following],
  );

  const handleLogoUpdated = useCallback((url: string) => {
    setPage((prev) => (prev ? { ...prev, logo: url } : prev));
  }, []);

  const handleCoverUpdated = useCallback((url: string) => {
    setPage((prev) => (prev ? { ...prev, coverPhoto: url } : prev));
  }, []);

  const handlePostDeleted = useCallback((postId: number) => {
    setPage((prev) =>
      prev
        ? {
            ...prev,
            posts: prev.posts.filter((p) => p.id !== postId),
            _count: { ...prev._count, posts: Math.max(0, prev._count.posts - 1) },
          }
        : prev,
    );
  }, []);

  const handleMessage = async () => {
    if (!session) {
      router.push('/login');
      return;
    }
    if (!messaging || !page || isOpeningChat) return;
    setIsOpeningChat(true);
    try {
      const existing = messaging.conversations.find((c) => c.otherParticipant.id === page.owner.id);
      if (existing) {
        messaging.selectConversation(existing.id);
      } else {
        await messaging.createConversation(page.owner.id);
      }
    } catch (error) {
      showToast({ title: error instanceof Error ? error.message : tCommon('somethingWentWrong'), type: 'error' });
    } finally {
      setIsOpeningChat(false);
    }
  };

  const handleFollow = async () => {
    if (!session) {
      router.push('/login');
      return;
    }
    setFollowLoading(true);
    const res = await fetch(`/api/business-pages/${id}/follow`, { method: 'POST' });
    if (res.ok) {
      const data = await res.json();
      setFollowing(data.following);
      if (data.following === true) trackConfirmedAction('follow');
      setPage((prev) => (prev ? { ...prev, followersCount: prev.followersCount + (data.following ? 1 : -1) } : prev));
    }
    setFollowLoading(false);
  };

  const photoPosts = useMemo(
    () => page?.posts.flatMap((p) => p.visualMedia.filter((m) => m.type === 'PHOTO').map((m) => m.url)) ?? [],
    [page?.posts],
  );

  const videoPosts = useMemo(
    () => page?.posts.flatMap((p) => p.visualMedia.filter((m) => m.type === 'VIDEO').map((m) => m.url)) ?? [],
    [page?.posts],
  );

  const { showVisualMediaModal } = useVisualMediaModal();

  const openPhotoModal = useCallback(
    (index: number) => {
      showVisualMediaModal({
        visualMedia: photoPosts.map((url) => ({ type: 'PHOTO' as VisualMediaType, url })),
        initialSlide: index,
      });
    },
    [photoPosts, showVisualMediaModal],
  );

  const openVideoModal = useCallback(
    (index: number) => {
      showVisualMediaModal({
        visualMedia: videoPosts.map((url) => ({ type: 'VIDEO' as VisualMediaType, url })),
        initialSlide: index,
      });
    },
    [videoPosts, showVisualMediaModal],
  );

  const handlePhotoGridClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      openPhotoModal(Number(e.currentTarget.dataset.index));
    },
    [openPhotoModal],
  );

  const handleVideoGridClick = useCallback(
    (e: MouseEvent<HTMLButtonElement>) => {
      openVideoModal(Number(e.currentTarget.dataset.index));
    },
    [openVideoModal],
  );

  const filteredPosts = useMemo(
    () => (page ? applyBusinessPagePostFilters(page.posts, postFilter) : []),
    [page, postFilter],
  );

  const mentionPosts = useMemo(() => filteredPosts.filter((post) => postHasMention(post.content)), [filteredPosts]);

  const activeFilterLabel = formatBusinessPagePostFilterLabel(postFilter);

  if (loading) {
    return (
      <div className="animate-pulse">
        <div className="h-56 bg-card/60 sm:h-72" />
        <div className="mx-auto max-w-6xl px-4 py-6">
          <div className="h-8 w-64 rounded-xl bg-card/60" />
        </div>
      </div>
    );
  }

  if (!page) {
    return (
      <div className="flex min-h-[60vh] flex-col items-center justify-center text-muted-foreground">
        <p className="text-lg font-semibold">{t('pageNotFound')}</p>
      </div>
    );
  }

  const isOwner = session?.user?.id === page.owner?.id;
  const initials = page.name
    .split(' ')
    .map((w) => w[0])
    .join('')
    .slice(0, 1)
    .toUpperCase();
  const websiteUrl = page.website ? (page.website.startsWith('http') ? page.website : `https://${page.website}`) : null;

  const showFeed = activeTab === 'All';

  return (
    <div className="flex min-h-screen flex-col bg-background">
      <DashboardNavbar
        title={page.name}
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

      <BusinessPageCoverPhotoEditor
        pageId={page.id}
        coverPhoto={page.coverPhoto}
        pageName={page.name}
        isOwner={isOwner}
        onUpdated={handleCoverUpdated}
      />

      <div className="mx-auto w-full max-w-6xl px-4 pb-10 sm:px-6">
        {/* Avatar + name overlap the banner; stats, bio, and actions sit below it */}
        <div className="relative">
          <div className="flex items-start gap-4">
            <div className="-mt-16 shrink-0 sm:-mt-20">
              <BusinessPageLogoEditor
                pageId={page.id}
                pageName={page.name}
                logo={page.logo}
                initials={initials}
                isOwner={isOwner}
                onUpdated={handleLogoUpdated}
              />
            </div>

            <div className="relative min-w-0 flex-1">
              <div className="relative flex min-w-0 flex-col items-start gap-1.5 pt-5">
                <div className="absolute left-0 top-0 z-10 w-max max-w-full -translate-y-1/2">
                  <div className="inline-flex min-w-0 max-w-full items-center gap-2 overflow-hidden rounded-lg border border-white/15 bg-slate-950/75 px-3 py-2 shadow-lg backdrop-blur-md">
                    <h1 className="min-w-0 truncate text-2xl font-bold text-white sm:text-3xl" title={page.name}>
                      {formatBusinessPageName(page.name)}
                    </h1>
                    {page.status === 'APPROVED' && (
                      <span
                        className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full bg-primary"
                        aria-label={tCommon('verified')}>
                        <Check className="h-3.5 w-3.5 text-slate-950" strokeWidth={3} />
                      </span>
                    )}
                  </div>
                </div>
                <div className="mt-6 flex w-full min-w-0 flex-wrap items-center justify-between gap-x-3 gap-y-2">
                  <p className="flex min-w-0 max-w-full flex-wrap items-center gap-x-1.5 text-sm font-medium text-muted-foreground">
                    <span className="whitespace-nowrap">{page.followersCount.toLocaleString()} followers</span>
                    <span aria-hidden>·</span>
                    <span className="whitespace-nowrap">{t('followingCountZero')}</span>
                    <span aria-hidden>·</span>
                    <span className="inline-flex min-w-0 items-center gap-1.5">
                      <Briefcase className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{translateBusinessPageCategory(t, page.category)}</span>
                    </span>
                  </p>
                  <div className="flex shrink-0 items-center gap-2 pb-0">
                    {isOwner ? (
                      <>
                        <Link
                          href={`/pages/${id}/dashboard`}
                          className="inline-flex h-8 items-center gap-2 rounded-lg bg-primary px-3 py-0 pb-0 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
                          <BarChart2 className="h-4 w-4" />
                          {t('professionalDashboard')}
                        </Link>
                        <AmanahButton
                          variant="outline"
                          size="small"
                          className="!h-8 !min-h-8 !py-0 !pb-0"
                          onClick={() => router.push(`/pages/${id}/edit`)}
                          leadingIcon={<Pencil className="h-4 w-4" />}>
                          {t('editPage')}
                        </AmanahButton>
                      </>
                    ) : (
                      <>
                        <AmanahButton
                          size="small"
                          className="!h-8 !min-h-8 !py-0 !pb-0"
                          leadingIcon={<MessageCircle className="h-4 w-4" />}
                          onClick={handleMessage}
                          disabled={isOpeningChat}>
                          {tCommon('message')}
                        </AmanahButton>
                        <AmanahButton
                          variant="outline"
                          size="small"
                          className="!h-8 !min-h-8 !py-0 !pb-0"
                          onClick={handleFollow}
                          disabled={followLoading}
                          leadingIcon={
                            following ? (
                              <CheckCircle className="h-4 w-4 !text-primary" />
                            ) : (
                              <Users className="h-4 w-4" />
                            )
                          }
                          trailingIcon={following ? <ChevronDown className="h-4 w-4" /> : undefined}>
                          {following ? tCommon('following') : tCommon('follow')}
                        </AmanahButton>
                      </>
                    )}
                    {!isOwner && following && <BusinessPageNotifyMenu pageId={page.id} />}
                    <BusinessPageMoreMenu pageId={page.id} pageName={page.name} isOwner={isOwner} />
                  </div>
                </div>
                {page.bio && <p className="max-w-2xl text-sm leading-relaxed text-foreground/90">{page.bio}</p>}
              </div>
            </div>
          </div>
        </div>

        <BusinessPageTabNav activeTab={activeTab} onTabChange={setActiveTab} pageId={page.id} isOwner={isOwner} />

        {/* Owner switch banner */}
        {isOwner && (
          <div className="mt-4 flex flex-wrap items-center justify-between gap-3 rounded-lg border border-border/50 bg-card/60 px-4 py-3">
            <div className="flex min-w-0 items-center gap-3">
              <AmanahAvatar name={page.name} src={page.logo} singleInitial />
              <p className="min-w-0 truncate text-sm text-foreground">
                {t.rich('switchInto', {
                  name: formatBusinessPageName(page.name),
                  bold: (chunks) => (
                    <span className="font-semibold" title={page.name}>
                      {chunks}
                    </span>
                  ),
                })}
              </p>
            </div>
            <Link
              href={`/pages/${id}/dashboard`}
              className="rounded-lg bg-primary px-4 py-2 text-sm font-semibold text-primary-foreground hover:bg-primary/90">
              {t('switchNow')}
            </Link>
          </div>
        )}

        {/* About tab — Facebook-style */}
        {activeTab === 'About' && (
          <BusinessPageAboutSection
            pageId={page.id}
            page={{
              name: page.name,
              category: page.category,
              about: page.about,
              bio: page.bio,
              address: page.address,
              location: page.location,
              phone: page.phone,
              website: page.website,
              openHours: page.openHours,
              halalCertified: page.halalCertified,
              halalCertificateNo: page.halalCertificateNo,
              halalValidUntil: page.halalValidUntil,
              ourValues: page.ourValues,
              followersCount: page.followersCount,
              createdAt: page.createdAt,
            }}
            photoPreview={photoPosts}
            onViewPhotos={() => setActiveTab('Photos')}
            onViewFollowers={() => setActiveTab('Followers')}
          />
        )}

        {/* Photos tab */}
        {activeTab === 'Photos' && (
          <div className="mt-4">
            {photoPosts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/50 py-16 text-center text-sm text-muted-foreground">
                {t('noPhotosYet')}
              </div>
            ) : (
              <div className="grid grid-cols-3 gap-1 sm:grid-cols-4 md:gap-2">
                {photoPosts.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    data-index={i}
                    onClick={handlePhotoGridClick}
                    className="aspect-square overflow-hidden rounded-md bg-muted/30">
                    <AmanahImage
                      src={src}
                      alt={t('pagePhotoAlt')}
                      variant="media"
                      className="h-full w-full object-cover"
                    />
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Videos tab */}
        {activeTab === 'Videos' && (
          <div className="mt-4">
            {videoPosts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/50 py-16 text-center text-sm text-muted-foreground">
                {t('noVideosYet')}
              </div>
            ) : (
              <div className="grid grid-cols-2 gap-2 sm:grid-cols-3 md:grid-cols-4">
                {videoPosts.map((src, i) => (
                  <button
                    key={src}
                    type="button"
                    data-index={i}
                    onClick={handleVideoGridClick}
                    className="relative aspect-square overflow-hidden rounded-md bg-black">
                    <video src={src} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                    <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                      <span className="flex h-10 w-10 items-center justify-center rounded-full bg-black/50">
                        <Play className="h-5 w-5 fill-white text-white" />
                      </span>
                    </div>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Followers tab */}
        {activeTab === 'Followers' && <BusinessPageFollowersList pageId={page.id} />}

        {/* Mentions tab */}
        {activeTab === 'Mentions' && (
          <div className="mt-4 space-y-4">
            <div className="rounded-lg border border-border/50 bg-card/60 px-4 py-3">
              <h2 className="text-lg font-bold text-foreground">{t('mentionsTitle')}</h2>
              <p className="mt-1 text-sm text-muted-foreground">{t('mentionsDescription', { name: page.name })}</p>
            </div>
            {mentionPosts.length === 0 ? (
              <div className="rounded-lg border border-dashed border-border/50 py-16 text-center text-sm text-muted-foreground">
                {t('noMentionsYet')}
              </div>
            ) : (
              mentionPosts.map((post) => (
                <BusinessPagePostCard
                  key={post.id}
                  post={post}
                  pageName={page.name}
                  pageLogo={page.logo}
                  isOwner={isOwner}
                  tracking={postTracking}
                  onPostDeleted={handlePostDeleted}
                  onPostEdited={fetchPage}
                />
              ))
            )}
          </div>
        )}

        {/* All — Facebook two-column layout */}
        {showFeed && (
          <div className="mt-4 grid gap-4 lg:grid-cols-[360px_minmax(0,1fr)]">
            {/* Left column — Details, Contact, Photos */}
            <div className="space-y-4">
              <InfoCard title={t('aboutDetails')}>
                <ul className="space-y-3 text-sm">
                  <li className="flex items-start gap-3 text-muted-foreground">
                    <Star className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{t('notYetRated')}</span>
                  </li>
                  <li className="flex items-start gap-3 text-muted-foreground">
                    <Clock className="mt-0.5 h-4 w-4 shrink-0" />
                    <span>{page.openHours || t('alwaysOpen')}</span>
                  </li>
                  {page.location && (
                    <li className="flex items-start gap-3">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
                      <span className="text-primary hover:underline">{page.location}</span>
                    </li>
                  )}
                  {page.address && !page.location && (
                    <li className="flex items-start gap-3 text-muted-foreground">
                      <MapPin className="mt-0.5 h-4 w-4 shrink-0" />
                      {page.address}
                    </li>
                  )}
                </ul>
              </InfoCard>

              <InfoCard title={t('aboutContact')}>
                <ul className="space-y-3 text-sm">
                  {page.phone && (
                    <li className="flex items-center gap-3 text-muted-foreground">
                      <Phone className="h-4 w-4 shrink-0" />
                      {page.phone}
                    </li>
                  )}
                  {websiteUrl && (
                    <li className="flex items-center gap-3">
                      <Mail className="h-4 w-4 shrink-0 text-muted-foreground" />
                      <a href={websiteUrl} target="_blank" rel="noreferrer" className="text-primary hover:underline">
                        {page.website}
                      </a>
                    </li>
                  )}
                  <li className="flex items-center gap-3">
                    <MessageCircle className="h-4 w-4 shrink-0 text-muted-foreground" />
                    <span className="truncate text-primary hover:underline" title={page.name}>
                      {formatBusinessPageName(page.name)}
                    </span>
                  </li>
                </ul>
              </InfoCard>

              {photoPosts.length > 0 && (
                <InfoCard title={t('tabPhotos')}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t('photosCount', { count: photoPosts.length })}
                    </span>
                    <AmanahButton
                      variant="ghost"
                      size="small"
                      onClick={() => setActiveTab('Photos')}
                      className="!min-h-0 !px-0 !py-0 !text-primary hover:!underline">
                      {t('seeAllPhotos')}
                    </AmanahButton>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {photoPosts.slice(0, 9).map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        data-index={i}
                        onClick={handlePhotoGridClick}
                        className="aspect-square overflow-hidden rounded-sm bg-muted/30">
                        <AmanahImage
                          src={src}
                          alt={t('pagePhotoAlt')}
                          variant="media"
                          className="h-full w-full object-cover"
                        />
                      </button>
                    ))}
                  </div>
                </InfoCard>
              )}

              {videoPosts.length > 0 && (
                <InfoCard title={t('tabVideos')}>
                  <div className="mb-3 flex items-center justify-between">
                    <span className="text-sm text-muted-foreground">
                      {t('videosCount', { count: videoPosts.length })}
                    </span>
                    <AmanahButton
                      variant="ghost"
                      size="small"
                      onClick={() => setActiveTab('Videos')}
                      className="!min-h-0 !px-0 !py-0 !text-primary hover:!underline">
                      {t('seeAllVideos')}
                    </AmanahButton>
                  </div>
                  <div className="grid grid-cols-3 gap-1">
                    {videoPosts.slice(0, 9).map((src, i) => (
                      <button
                        key={src}
                        type="button"
                        data-index={i}
                        onClick={handleVideoGridClick}
                        className="relative aspect-square overflow-hidden rounded-sm bg-black">
                        <video src={src} className="h-full w-full object-cover" muted playsInline preload="metadata" />
                        <div className="pointer-events-none absolute inset-0 flex items-center justify-center bg-black/25">
                          <Play className="h-4 w-4 fill-white text-white" />
                        </div>
                      </button>
                    ))}
                  </div>
                </InfoCard>
              )}

              {page.halalCertified && (
                <InfoCard title={t('halalCertified')}>
                  <div className="flex items-center gap-2 text-green-500">
                    <Shield className="h-5 w-5" />
                    <span className="text-sm font-semibold">{t('verifiedHalalBusiness')}</span>
                  </div>
                </InfoCard>
              )}
            </div>

            {/* Right column — Posts feed */}
            <div className="space-y-4">
              <div className="flex items-center justify-between">
                <div>
                  <h2 className="text-lg font-bold text-foreground">{tCommon('posts')}</h2>
                  {activeFilterLabel && (
                    <p className="text-xs text-muted-foreground">
                      {t('showingPostsFrom', { label: activeFilterLabel })}
                    </p>
                  )}
                </div>
                <AmanahButton
                  variant={isBusinessPagePostFilterActive(postFilter) ? 'secondary' : 'outline'}
                  size="small"
                  onClick={() => setPostFiltersOpen(true)}
                  leadingIcon={<SlidersHorizontal className="h-4 w-4" />}>
                  {tCommon('filters')}
                </AmanahButton>
              </div>

              <BusinessPagePostFiltersDialog
                open={postFiltersOpen}
                onOpenChange={setPostFiltersOpen}
                posts={page.posts}
                appliedFilter={postFilter}
                onApply={setPostFilter}
              />

              {isOwner && page.status === 'APPROVED' && (
                <>
                  <BusinessPageAIPostSuggestions
                    pageId={page.id}
                    pageName={page.name}
                    pageLogo={page.logo}
                    pageCategory={page.category}
                    onPostCreated={fetchPage}
                  />
                  <BusinessPagePostComposer
                    pageId={page.id}
                    pageName={page.name}
                    pageLogo={page.logo}
                    onPostCreated={fetchPage}
                  />
                </>
              )}

              {filteredPosts.length === 0 ? (
                <div className="rounded-lg border border-dashed border-border/50 py-16 text-center text-sm text-muted-foreground">
                  {page.posts.length === 0 ? (
                    <>
                      {t('noPostsYet')}
                      {isOwner && page.status === 'APPROVED' && (
                        <AmanahButton
                          variant="ghost"
                          fullWidth
                          onClick={() =>
                            launchCreateBusinessPagePost({
                              pageId: page.id,
                              pageName: page.name,
                              pageLogo: page.logo,
                              onSuccess: fetchPage,
                            })
                          }
                          className="mt-2 !text-primary hover:!underline">
                          {t('createFirstPost')}
                        </AmanahButton>
                      )}
                    </>
                  ) : (
                    <>
                      {t('noPostsMatchFilter')}
                      <AmanahButton
                        variant="ghost"
                        fullWidth
                        onClick={() => setPostFilter(EMPTY_BUSINESS_PAGE_POST_FILTER)}
                        className="mt-2 !text-primary hover:!underline">
                        {tCommon('clearFilters')}
                      </AmanahButton>
                    </>
                  )}
                </div>
              ) : (
                filteredPosts.map((post) => (
                  <BusinessPagePostCard
                    key={post.id}
                    post={post}
                    pageName={page.name}
                    pageLogo={page.logo}
                    isOwner={isOwner}
                    tracking={postTracking}
                    onPostDeleted={handlePostDeleted}
                    onPostEdited={fetchPage}
                  />
                ))
              )}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
