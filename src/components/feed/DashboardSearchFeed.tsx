'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import Link from 'next/link';
import { useCallback, useEffect, useMemo, useRef, useState, useTransition, type MouseEvent } from 'react';
import { Search, Play, FileText, Image as ImageIcon, Users, AlertCircle, Tv } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { GetUser } from '@/types/definitions';
import { cn } from '@/lib/cn';
import format from 'date-fns/format';
import { Post } from '@/components/posts';
import { CONTENT_SOURCE } from '@/lib/analytics-events';
import { VideoCard } from '@/app/(protected)/videos/components/VideoCard';
import { VideoCard as ChannelVideoCard } from '@/components/videos/VideoCard';
import { ChannelCard } from '@/components/channel';
import useOnScreen from '@/hooks/useOnScreen';
import { useFriendsMutations } from '@/features/friends';
import { AmanahEmptyState, AmanahTab, AmanahTabList, AmanahTabs } from '@/components/shared/amanah';
import { useSessionUserData } from '@/hooks/useSessionUserData';
import { useUserQuery } from '@/features/profile';
import { evaluateGenderInteraction } from '@/lib/genderEvaluation';
import {
  useDashboardSearchAll,
  useDashboardSearchPaginated,
  useDashboardSearchPeople,
  useDashboardSearchVideos,
} from '@/features/posts/hooks/useDashboardSearch';

interface DashboardSearchFeedProps {
  query: string;
  activeTab: string;
}

const TABS = [
  { id: 'all', labelKey: 'tabAll' as const, icon: Search },
  { id: 'videos', labelKey: 'tabVideos' as const, icon: Play },
  { id: 'posts', labelKey: 'tabPosts' as const, icon: FileText },
  { id: 'images', labelKey: 'tabImages' as const, icon: ImageIcon },
  { id: 'channels', labelKey: 'tabChannels' as const, icon: Tv },
  { id: 'people', labelKey: 'tabPeople' as const, icon: Users },
];

export function DashboardSearchFeed({ query, activeTab }: DashboardSearchFeedProps) {
  const t = useTranslations('feed');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const handleTabChange = useCallback(
    (tabId: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? '');
      params.set('tab', tabId);
      const url = `${pathname}?${params.toString()}`;
      startTransition(() => {
        router.push(url, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );

  return (
    <div className="flex w-full flex-col pb-10">
      {/* Search Header Info */}
      <div className="mb-4">
        <p className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">
          {t('searchResultsFor')} <span className="font-bold text-foreground">&ldquo;{query}&rdquo;</span>
        </p>
      </div>

      {/* Tabs list */}
      <AmanahTabs value={activeTab} onValueChange={handleTabChange} variant="pill" className="mb-6">
        <AmanahTabList className="no-scrollbar gap-2 border-b border-[var(--amanah-border)] pb-3">
          {TABS.map((tab) => {
            const Icon = tab.icon;
            return (
              <AmanahTab key={tab.id} value={tab.id}>
                <span className="inline-flex items-center gap-1.5">
                  <Icon className="h-3.5 w-3.5" />
                  {t(tab.labelKey)}
                </span>
              </AmanahTab>
            );
          })}
        </AmanahTabList>
      </AmanahTabs>

      {/* Tabs Content */}
      <div className="w-full">
        {activeTab === 'all' && <TabAll query={query} onSwitchTab={handleTabChange} />}
        {activeTab === 'videos' && <TabVideos query={query} />}
        {activeTab === 'posts' && <TabPosts query={query} />}
        {activeTab === 'images' && <TabImages query={query} />}
        {activeTab === 'channels' && <TabChannels query={query} />}
        {activeTab === 'people' && <TabPeople query={query} />}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// TAB ALL VIEW
// ----------------------------------------------------
function TabAll({ query, onSwitchTab }: { query: string; onSwitchTab: (tabId: string) => void }) {
  const t = useTranslations('feed');
  const { data, isLoading, isError, error } = useDashboardSearchAll({ q: query });
  const [commentsState, setCommentsState] = useState<Record<number, boolean>>({});

  const toggleComments = useCallback((postId: number) => {
    setCommentsState((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  }, []);

  if (isLoading) {
    return (
      <div className="animate-fade-in space-y-8">
        <div className="space-y-4">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            <PersonSkeleton />
            <PersonSkeleton />
            <PersonSkeleton />
          </div>
        </div>
        <div className="space-y-4">
          <div className="h-5 w-40 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            <VideoSkeleton />
            <VideoSkeleton />
            <VideoSkeleton />
            <VideoSkeleton />
          </div>
        </div>
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error?.message || t('failedSearchResults')} />;
  }

  const hasChannels = data?.channels && data.channels.length > 0;
  const hasPeople = data?.people && data.people.length > 0;
  const hasVideos = data?.videos && data.videos.length > 0;
  const hasPosts = data?.posts && data.posts.length > 0;

  if (!hasChannels && !hasPeople && !hasVideos && !hasPosts) {
    return <EmptyState query={query} />;
  }

  return (
    <div className="animate-fade-in space-y-8">
      {/* Channels Section */}
      {hasChannels && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/30 pb-2">
            <h3 className="text-base font-bold text-foreground">{t('tabChannels')}</h3>
            <button
              onClick={() => onSwitchTab('channels')}
              className="text-xs font-semibold text-primary hover:underline">
              {t('seeAll')}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {data.channels.slice(0, 3).map((channel) => (
              <div key={channel.id} className="group relative">
                <ChannelCard
                  name={channel.name}
                  handle={channel.handle}
                  avatar={channel.avatar}
                  banner={channel.banner}
                  about={channel.about}
                  subscriberCount={channel.subscriberCount}
                  isSubscribedByMe={channel.isSubscribedByMe}
                />
              </div>
            ))}
          </div>
        </div>
      )}

      {/* People Section */}
      {hasPeople && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/30 pb-2">
            <h3 className="text-base font-bold text-foreground">{t('tabPeople')}</h3>
            <button
              onClick={() => onSwitchTab('people')}
              className="text-xs font-semibold text-primary hover:underline">
              {t('seeAll')}
            </button>
          </div>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
            {data.people.slice(0, 4).map((person) => (
              <PersonCard key={person.id} person={person} />
            ))}
          </div>
        </div>
      )}

      {/* Videos Section */}
      {hasVideos && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/30 pb-2">
            <h3 className="text-base font-bold text-foreground">{t('tabVideos')}</h3>
            <button
              onClick={() => onSwitchTab('videos')}
              className="text-xs font-semibold text-primary hover:underline">
              {t('seeAll')}
            </button>
          </div>
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {data.videos.slice(0, 4).map((post) => (
              <div key={post.id} className="space-y-2">
                <VideoCard post={post} routePath="/feed" />
                <div className="space-y-1">
                  <h4 className="line-clamp-2 text-sm font-semibold leading-tight text-foreground">
                    {post.content || t('untitledVideo')}
                  </h4>
                  <p className="text-xs text-muted-foreground">{post.user.name}</p>
                  <p className="text-[10px] text-muted-foreground/80">
                    {format(new Date(post.createdAt), 'MMM dd, yyyy')}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Posts Section */}
      {hasPosts && (
        <div className="space-y-4">
          <div className="flex items-center justify-between border-b border-border/30 pb-2">
            <h3 className="text-base font-bold text-foreground">{t('postsAndUpdates')}</h3>
            <button onClick={() => onSwitchTab('posts')} className="text-xs font-semibold text-primary hover:underline">
              {t('seeAll')}
            </button>
          </div>
          <div className="mx-auto max-w-2xl space-y-4">
            {data.posts.slice(0, 3).map((post, idx) => (
              <Post
                key={post.id}
                id={post.id}
                contentSource={CONTENT_SOURCE.SEARCH_RESULTS}
                commentsShown={commentsState[post.id] || false}
                toggleComments={toggleComments}
                index={idx}
              />
            ))}
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------
// TAB VIDEOS VIEW (Paginated / Infinite Scroll)
// ----------------------------------------------------
function TabVideos({ query }: { query: string }) {
  const t = useTranslations('feed');
  const router = useRouter();
  const searchParams = useSearchParams();
  const pathname = usePathname();
  const [, startTransition] = useTransition();

  const videoType = searchParams?.get('videoType') || 'all';
  const duration = searchParams?.get('duration') || 'any';
  const uploadDate = searchParams?.get('uploadDate') || 'any';
  const sort = searchParams?.get('sort') || 'recent';

  const setFilter = useCallback(
    (key: string, value: string) => {
      const params = new URLSearchParams(searchParams?.toString() ?? '');
      if (value === 'all' || value === 'any' || value === 'recent') {
        params.delete(key);
      } else {
        params.set(key, value);
      }
      startTransition(() => {
        router.push(`${pathname}?${params.toString()}`, { scroll: false });
      });
    },
    [pathname, router, searchParams],
  );

  const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } = useDashboardSearchVideos({
    q: query,
  });

  const bottomRef = useRef<HTMLDivElement>(null);
  const isBottomVisible = useOnScreen(bottomRef, '200px');

  useEffect(() => {
    if (isBottomVisible && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [isBottomVisible, hasNextPage, isFetchingNextPage, fetchNextPage]);

  const items = data?.pages.flatMap((page) => page.items) || [];

  const typeOptions = [
    { value: 'all', label: t('typeAll') },
    { value: 'short', label: t('typeShort') },
    { value: 'long', label: t('typeLong') },
  ];
  const sortOptions = [
    { value: 'recent', label: t('sortMostRecent') },
    { value: 'liked', label: t('sortMostLiked') },
  ];
  const durationOptions = [
    { value: 'any', label: t('durationAny') },
    { value: 'short', label: t('durationUnder4') },
    { value: 'medium', label: t('duration4to20') },
    { value: 'long', label: t('durationOver20') },
  ];
  const uploadDateOptions = [
    { value: 'any', label: t('uploadAnyTime') },
    { value: 'today', label: t('uploadToday') },
    { value: 'week', label: t('uploadThisWeek') },
    { value: 'month', label: t('uploadThisMonth') },
    { value: 'year', label: t('uploadThisYear') },
  ];

  return (
    <div className="space-y-4">
      {/* Filter Bar — YouTube-style columns */}
      <div className="mb-2 overflow-x-auto rounded-xl border border-border/50 bg-card">
        <div className="flex min-w-max divide-x divide-border/50">
          {/* TYPE */}
          <div className="flex min-w-[140px] flex-col px-6 py-4">
            <span className="mb-3 border-b border-border/40 pb-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {t('filterType')}
            </span>
            <div className="flex flex-col gap-2">
              {typeOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilter('videoType', opt.value)}
                  className={cn(
                    'text-left text-sm leading-snug transition-colors',
                    videoType === opt.value ? 'font-semibold text-primary' : 'text-foreground hover:text-primary',
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* DURATION */}
          <div className="flex min-w-[160px] flex-col px-6 py-4">
            <span className="mb-3 border-b border-border/40 pb-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {t('filterDuration')}
            </span>
            <div className="flex flex-col gap-2">
              {durationOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilter('duration', opt.value)}
                  className={cn(
                    'text-left text-sm leading-snug transition-colors',
                    duration === opt.value ? 'font-semibold text-primary' : 'text-foreground hover:text-primary',
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* UPLOAD DATE */}
          <div className="flex min-w-[150px] flex-col px-6 py-4">
            <span className="mb-3 border-b border-border/40 pb-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {t('filterUploadDate')}
            </span>
            <div className="flex flex-col gap-2">
              {uploadDateOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilter('uploadDate', opt.value)}
                  className={cn(
                    'text-left text-sm leading-snug transition-colors',
                    uploadDate === opt.value ? 'font-semibold text-primary' : 'text-foreground hover:text-primary',
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>

          {/* SORT BY */}
          <div className="flex min-w-[140px] flex-col px-6 py-4">
            <span className="mb-3 border-b border-border/40 pb-3 text-[11px] font-bold uppercase tracking-widest text-muted-foreground">
              {t('filterSortBy')}
            </span>
            <div className="flex flex-col gap-2">
              {sortOptions.map((opt) => (
                <button
                  key={opt.value}
                  onClick={() => setFilter('sort', opt.value)}
                  className={cn(
                    'text-left text-sm leading-snug transition-colors',
                    sort === opt.value ? 'font-semibold text-primary' : 'text-foreground hover:text-primary',
                  )}>
                  {opt.label}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Content */}
      {isLoading && (
        <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
          {Array.from({ length: 8 }).map((_, i) => (
            <VideoSkeleton key={i} />
          ))}
        </div>
      )}
      {isError && <ErrorState message={error?.message || t('failedVideos')} />}
      {!isLoading && !isError && items.length === 0 && <EmptyState query={query} category="videos" />}
      {!isLoading && !isError && items.length > 0 && (
        <div className="space-y-6">
          <div className="grid grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
            {items.map((video) => (
              <ChannelVideoCard key={video.id} video={video} />
            ))}
          </div>
          <div ref={bottomRef} className="flex w-full justify-center py-4">
            {isFetchingNextPage && (
              <div className="grid w-full grid-cols-[repeat(auto-fill,minmax(220px,1fr))] gap-4">
                {Array.from({ length: 4 }).map((_, i) => (
                  <VideoSkeleton key={i} />
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

// ----------------------------------------------------
// TAB POSTS VIEW (Paginated / Infinite Scroll)
// ----------------------------------------------------
function TabPosts({ query }: { query: string }) {
  const t = useTranslations('feed');
  const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useDashboardSearchPaginated({ q: query, type: 'posts' });

  const [commentsState, setCommentsState] = useState<Record<number, boolean>>({});
  const toggleComments = useCallback((postId: number) => {
    setCommentsState((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  }, []);

  const bottomRef = useRef<HTMLDivElement>(null);
  const isBottomVisible = useOnScreen(bottomRef, '200px');

  useEffect(() => {
    if (isBottomVisible && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [isBottomVisible, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <PostSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error?.message || t('failedPosts')} />;
  }

  const items = data?.pages.flatMap((page) => page.items) || [];

  if (items.length === 0) {
    return <EmptyState query={query} category="posts" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {items.map((post, idx) => (
        <Post
          key={post.id}
          id={post.id}
          contentSource={CONTENT_SOURCE.SEARCH_RESULTS}
          commentsShown={commentsState[post.id] || false}
          toggleComments={toggleComments}
          index={idx}
        />
      ))}

      <div ref={bottomRef} className="flex justify-center py-4">
        {isFetchingNextPage && (
          <div className="w-full space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <PostSkeleton key={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// TAB IMAGES VIEW (Paginated / Infinite Scroll)
// ----------------------------------------------------
function TabImages({ query }: { query: string }) {
  const t = useTranslations('feed');
  const { data, isLoading, isError, error, fetchNextPage, hasNextPage, isFetchingNextPage } =
    useDashboardSearchPaginated({ q: query, type: 'images' });

  const [commentsState, setCommentsState] = useState<Record<number, boolean>>({});
  const toggleComments = useCallback((postId: number) => {
    setCommentsState((prev) => ({
      ...prev,
      [postId]: !prev[postId],
    }));
  }, []);

  const bottomRef = useRef<HTMLDivElement>(null);
  const isBottomVisible = useOnScreen(bottomRef, '200px');

  useEffect(() => {
    if (isBottomVisible && hasNextPage && !isFetchingNextPage) {
      fetchNextPage();
    }
  }, [isBottomVisible, hasNextPage, isFetchingNextPage, fetchNextPage]);

  if (isLoading) {
    return (
      <div className="mx-auto max-w-2xl space-y-4">
        {Array.from({ length: 3 }).map((_, i) => (
          <PostSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error?.message || t('failedImages')} />;
  }

  const items = data?.pages.flatMap((page) => page.items) || [];

  if (items.length === 0) {
    return <EmptyState query={query} category="images" />;
  }

  return (
    <div className="mx-auto max-w-2xl space-y-4">
      {items.map((post, idx) => (
        <Post
          key={post.id}
          id={post.id}
          contentSource={CONTENT_SOURCE.SEARCH_RESULTS}
          commentsShown={commentsState[post.id] || false}
          toggleComments={toggleComments}
          index={idx}
        />
      ))}

      <div ref={bottomRef} className="flex justify-center py-4">
        {isFetchingNextPage && (
          <div className="w-full space-y-4">
            {Array.from({ length: 2 }).map((_, i) => (
              <PostSkeleton key={i} />
            ))}
          </div>
        )}
      </div>
    </div>
  );
}

// ----------------------------------------------------
// TAB CHANNELS VIEW
// ----------------------------------------------------
function TabChannels({ query }: { query: string }) {
  const t = useTranslations('feed');
  const { data, isLoading, isError, error } = useDashboardSearchPeople({ q: query });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <PersonSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error?.message || t('failedChannels')} />;
  }

  const hasChannels = data?.channels && data.channels.length > 0;

  if (!hasChannels) {
    return <EmptyState query={query} category="channels" />;
  }

  return (
    <div className="animate-fade-in space-y-8">
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{t('tabChannels')}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
          {data.channels.map((channel) => (
            <ChannelCard
              key={channel.id}
              name={channel.name}
              handle={channel.handle}
              avatar={channel.avatar}
              banner={channel.banner}
              about={channel.about}
              subscriberCount={channel.subscriberCount}
              isSubscribedByMe={channel.isSubscribedByMe}
            />
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// TAB PEOPLE VIEW
// ----------------------------------------------------
function TabPeople({ query }: { query: string }) {
  const t = useTranslations('feed');
  const { data, isLoading, isError, error } = useDashboardSearchPeople({ q: query });

  if (isLoading) {
    return (
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
        {Array.from({ length: 6 }).map((_, i) => (
          <PersonSkeleton key={i} />
        ))}
      </div>
    );
  }

  if (isError) {
    return <ErrorState message={error?.message || t('failedPeople')} />;
  }

  const hasPeople = data?.people && data.people.length > 0;

  if (!hasPeople) {
    return <EmptyState query={query} category="people" />;
  }

  return (
    <div className="animate-fade-in space-y-8">
      <div className="space-y-4">
        <h3 className="text-sm font-bold uppercase tracking-wider text-muted-foreground">{t('tabPeople')}</h3>
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
          {data.people.map((person) => (
            <PersonCard key={person.id} person={person} />
          ))}
        </div>
      </div>
    </div>
  );
}

// ----------------------------------------------------
// HELPER CARD & STATE COMPONENTS
// ----------------------------------------------------

function PersonCard({ person: initialPerson }: { person: GetUser }) {
  const t = useTranslations('feed');
  const [currentUser] = useSessionUserData();
  const { data: userQueryData } = useUserQuery(initialPerson.id);
  const person = userQueryData ?? initialPerson;

  const isGenderRestricted = useMemo(() => {
    if (!currentUser || !person) return false;
    if (currentUser.id === person.id) return false;
    const check = evaluateGenderInteraction(
      {
        gender: currentUser.gender as any,
        isVerifiedChannelOwner: currentUser.isVerifiedChannelOwner,
      },
      {
        gender: person.gender as any,
        isVerifiedChannelOwner: person.isVerifiedChannelOwner,
      },
    );
    return !check.isAllowed ? check.reason || t('genderRestricted') : false;
  }, [currentUser, person, t]);

  const { sendRequestMutation, cancelRequestMutation, acceptRequestMutation, unfriendMutation } = useFriendsMutations({
    targetUserId: person.id,
  });
  const [hovered, setHovered] = useState(false);
  const { friendStatus } = person;
  const requestId = person.pendingRequestId;

  const isMutating =
    sendRequestMutation.isPending ||
    cancelRequestMutation.isPending ||
    acceptRequestMutation.isPending ||
    unfriendMutation.isPending;

  const handleFollowToggle = (e: MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (friendStatus === 'FRIENDS') {
      unfriendMutation.mutate();
    } else if (friendStatus === 'PENDING_OUTGOING' && requestId) {
      cancelRequestMutation.mutate({ requestId });
    } else if (friendStatus === 'PENDING_INCOMING' && requestId) {
      acceptRequestMutation.mutate({ requestId });
    } else {
      sendRequestMutation.mutate();
    }
  };

  const initials = person.name
    ? person.name.charAt(0).toUpperCase()
    : person.username
    ? person.username.charAt(0).toUpperCase()
    : '?';

  return (
    <div className="flex items-center justify-between rounded-2xl border border-slate-100 bg-white p-4 transition-all hover:shadow-md dark:border-slate-800 dark:bg-slate-800/40">
      <Link href={`/${person.username}`} className="flex min-w-0 flex-1 items-center gap-3 sm:gap-4">
        {person.profilePhoto ? (
          <img
            src={person.profilePhoto}
            alt={person.name}
            className="h-12 w-12 shrink-0 rounded-full border border-slate-100 object-cover dark:border-slate-800"
          />
        ) : (
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-primary/30 to-primary/10 text-base font-bold text-primary">
            {initials}
          </div>
        )}
        <div className="min-w-0 flex-1">
          <h4 className="truncate text-sm font-semibold text-foreground">{person.name}</h4>
          <p className="truncate text-xs text-muted-foreground">@{person.username}</p>
          {person.followerCount !== null && (
            <p className="mt-0.5 text-[10px] font-medium text-muted-foreground">
              {person.followerCount} {person.followerCount === 1 ? t('follower') : t('followers')}
            </p>
          )}
          {person.bio && (
            <p className="mt-1 line-clamp-1 text-[11px] leading-normal text-slate-500 dark:text-slate-400">
              {person.bio}
            </p>
          )}
        </div>
      </Link>
      <button
        type="button"
        onClick={handleFollowToggle}
        onMouseEnter={() => setHovered(true)}
        onMouseLeave={() => setHovered(false)}
        disabled={isMutating || (Boolean(isGenderRestricted) && friendStatus === 'NONE')}
        title={Boolean(isGenderRestricted) && friendStatus === 'NONE' ? String(isGenderRestricted) : undefined}
        className={cn(
          'ml-3 shrink-0 rounded-full border px-3.5 py-1.5 text-xs font-bold transition-all duration-200',
          friendStatus === 'FRIENDS' || friendStatus === 'PENDING_OUTGOING'
            ? hovered
              ? 'border-destructive bg-destructive/10 text-destructive hover:bg-destructive/20'
              : 'border-slate-200 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300'
            : Boolean(isGenderRestricted) && friendStatus === 'NONE'
            ? 'cursor-not-allowed border-border bg-muted text-muted-foreground opacity-60'
            : 'border-primary bg-primary text-white shadow-sm hover:bg-primary/95',
        )}>
        {friendStatus === 'FRIENDS'
          ? hovered
            ? t('unfriend')
            : t('friends')
          : friendStatus === 'PENDING_OUTGOING'
          ? hovered
            ? t('cancel')
            : t('requested')
          : friendStatus === 'PENDING_INCOMING'
          ? t('accept')
          : Boolean(isGenderRestricted) && friendStatus === 'NONE'
          ? t('restricted')
          : t('addFriend')}
      </button>
    </div>
  );
}

function VideoSkeleton() {
  return (
    <div className="space-y-3">
      <div className="aspect-square w-full animate-pulse rounded-2xl bg-slate-200 dark:bg-slate-800" />
      <div className="space-y-2">
        <div className="h-4 w-full animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-2/3 animate-pulse rounded bg-slate-200 dark:bg-slate-800" />
      </div>
    </div>
  );
}

function PostSkeleton() {
  return (
    <div className="mb-4 animate-pulse space-y-4 rounded-2xl border border-border/50 bg-card p-6 shadow-sm">
      <div className="flex items-center gap-3">
        <div className="h-12 w-12 rounded-full bg-slate-200 dark:bg-slate-800" />
        <div className="flex-1 space-y-2">
          <div className="h-4 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
          <div className="h-3 w-1/4 rounded bg-slate-200 dark:bg-slate-800" />
        </div>
      </div>
      <div className="h-16 rounded bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}

function PersonSkeleton() {
  return (
    <div className="flex animate-pulse items-center gap-4 rounded-2xl border border-slate-100 bg-white p-4 dark:border-slate-800 dark:bg-slate-800/40">
      <div className="h-14 w-14 shrink-0 rounded-full bg-slate-200 dark:bg-slate-800" />
      <div className="min-w-0 flex-1 space-y-2">
        <div className="h-4 w-1/2 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-1/3 rounded bg-slate-200 dark:bg-slate-800" />
        <div className="h-3 w-3/4 rounded bg-slate-200 dark:bg-slate-800" />
      </div>
      <div className="h-8 w-20 shrink-0 rounded-full bg-slate-200 dark:bg-slate-800" />
    </div>
  );
}

function EmptyState({ query, category }: { query: string; category?: string }) {
  const t = useTranslations('feed');
  return (
    <AmanahEmptyState
      icon={<Search className="h-6 w-6" />}
      title={t('noMatchesTitle')}
      description={
        category ? t('noMatchesCategoryDescription', { category, query }) : t('noMatchesDescription', { query })
      }
    />
  );
}

function ErrorState({ message }: { message: string }) {
  const t = useTranslations('feed');
  return (
    <div className="flex flex-col items-center justify-center py-12 text-center text-destructive">
      <AlertCircle className="mb-3 h-10 w-10" />
      <h3 className="text-base font-semibold">{t('somethingWentWrong')}</h3>
      <p className="mt-1 max-w-md text-xs text-muted-foreground">{message}</p>
    </div>
  );
}
