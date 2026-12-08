'use client';

import { ThemeSwitch } from '@/components/shared/misc';
import Link from 'next/link';
import { useState, useEffect, useCallback, useRef, type ChangeEvent } from 'react';
import { useSession } from 'next-auth/react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { ArrowLeft } from 'lucide-react';
import { DashboardNavbar } from '@/components/shared/dashboard';
import { DiscoverCategories } from '@/components/discovery';
import { mainCategories, extraCategories } from '@/components/discovery/DiscoverCategories';
import { AmanahEmptyState } from '@/components/shared/amanah';
import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { useTranslations } from 'next-intl';
import { SectionHeading } from '@/app/(protected)/feed/channels/components/DiscoverySection';
import { ChannelGridSkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import { BrowseChannelCard, type BrowseChannel } from './components/BrowseChannelCard';
import { DiscoverChannelsHome } from './components/DiscoverChannelsHome';
import { useSearchTracking } from '@/hooks/useSearchTracking';

const PAGE_SIZE = 15;
const CATEGORIES = [...mainCategories, ...extraCategories];

interface ChannelsResponse {
  channels: BrowseChannel[];
  pagination: { page: number; total: number; totalPages: number };
}

export default function ChannelsPage() {
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const tDiscover = useTranslations('discover');
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;
  const { trackSearchPerformed, trackSearchResultImpression, trackSearchResultClicked } = useSearchTracking({
    userId,
    context: 'channels_page',
  });
  const lastTrackedSearch = useRef<string | null>(null);
  const trackedImpressions = useRef(new Set<string>());
  const [activeSearch, setActiveSearch] = useState<{ key: string; id: string } | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedQuery, setDebouncedQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState('ALL');

  // debounce
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedQuery(searchQuery);
    }, 500);
    return () => clearTimeout(timer);
  }, [searchQuery]);

  // Most-subscribed channels first; the API maps Discover labels to channel categories.
  // The default view (no search, no category chosen) is the sectioned home; the flat list is for filtering.
  const showHome = !debouncedQuery && selectedCategory === 'ALL';

  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } = useInfiniteQuery<ChannelsResponse>({
    enabled: !showHome,
    queryKey: ['browse-channels', selectedCategory, debouncedQuery],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        sort: 'popular',
        page: String(pageParam),
        limit: String(PAGE_SIZE),
        excludeSubscribed: 'true',
      });
      if (debouncedQuery) params.append('query', debouncedQuery);
      if (selectedCategory !== 'ALL') params.append('category', selectedCategory);
      const res = await fetch(`/api/channels?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load channels');
      return res.json();
    },
    getNextPageParam: (last) =>
      last.pagination.page < last.pagination.totalPages ? last.pagination.page + 1 : undefined,
  });

  const channels = data?.pages.flatMap((page) => page.channels) ?? [];

  useEffect(() => {
    const query = debouncedQuery.trim();
    if (!query) {
      lastTrackedSearch.current = null;
      setActiveSearch(null);
      return;
    }
    const resultCount = data?.pages[0]?.pagination.total;
    if (typeof resultCount !== 'number' || !Number.isSafeInteger(resultCount) || resultCount < 0) return;
    const key = JSON.stringify([query, selectedCategory]);
    if (lastTrackedSearch.current === key) return;
    lastTrackedSearch.current = key;
    trackedImpressions.current.clear();
    const id = trackSearchPerformed({ query, resultCount, searchType: 'all', categoryFilter: selectedCategory });
    setActiveSearch({ key, id });
  }, [data, debouncedQuery, selectedCategory, trackSearchPerformed]);

  useEffect(() => {
    const key = JSON.stringify([debouncedQuery.trim(), selectedCategory]);
    if (!activeSearch || activeSearch.key !== key) return;
    channels.forEach((channel, index) => {
      const resultContentId = String(channel.id);
      const impressionKey = `${activeSearch.id}:channel:${resultContentId}`;
      if (trackedImpressions.current.has(impressionKey)) return;
      trackedImpressions.current.add(impressionKey);
      trackSearchResultImpression({
        searchId: activeSearch.id,
        resultPosition: index + 1,
        resultContentId,
        resultType: 'channel',
      });
    });
  }, [activeSearch, channels, debouncedQuery, selectedCategory, trackSearchResultImpression]);

  const handleSearchChange = useCallback((e: ChangeEvent<HTMLInputElement>) => {
    setSearchQuery(e.target.value);
  }, []);

  const handleClearSearch = useCallback(() => {
    setSearchQuery('');
  }, []);

  const handleLoadMore = useCallback(() => {
    fetchNextPage();
  }, [fetchNextPage]);

  const selected = CATEGORIES.find((item) => item.value === selectedCategory);
  const categoryLabel = selected && selected.value !== 'ALL' ? tDiscover(selected.labelKey) : null;

  let sectionTitle = t('browseChannelsTitle');
  if (debouncedQuery) {
    sectionTitle = t('searchResultsTitle', { query: debouncedQuery });
  } else if (categoryLabel) {
    sectionTitle = t('popularIn', { category: categoryLabel });
  }

  return (
    <div className="flex flex-col">
      <DashboardNavbar
        title={t('pageTitle')}
        actions={
          <div className="relative w-full max-w-[500px]">
            <input
              type="text"
              value={searchQuery}
              onChange={handleSearchChange}
              placeholder={tCommon('search')}
              className="h-[40px] w-full rounded-full border border-transparent bg-[#F4F4F5] px-6 text-sm outline-none focus:border-blue-500/50 dark:bg-gray-800"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={handleClearSearch}
                className="absolute right-4 top-1/2 -translate-y-1/2 text-xs font-semibold text-gray-500 hover:text-gray-700 dark:hover:text-gray-300">
                {t('clear')}
              </button>
            )}
          </div>
        }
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

      <div className="flex flex-col gap-4 p-6">
        {/* Breadcrumb + page heading */}
        <div className="space-y-3">
          <nav className="flex items-center gap-2 text-sm">
            <Link
              href="/feed/channels"
              className="inline-flex items-center gap-1.5 font-medium text-[var(--amanah-primary)] hover:underline">
              <ArrowLeft className="h-4 w-4 rtl:rotate-180" />
              {t('pageTitle')}
            </Link>
            <span className="text-[var(--amanah-text-muted)]">/</span>
            <span className="text-[var(--amanah-text-muted)]">{t('browseChannelsBreadcrumb')}</span>
          </nav>
        </div>

        {/* Categories */}
        <DiscoverCategories selectedCategory={selectedCategory} onSelect={setSelectedCategory} />

        {showHome ? (
          // Default view: popular, trending, then every category with its own "Show more".
          <DiscoverChannelsHome />
        ) : (
          <section className="space-y-4">
            <SectionHeading title={sectionTitle} />
            {isLoading ? (
              <LoadingSkeleton>
                <ChannelGridSkeleton />
              </LoadingSkeleton>
            ) : channels.length === 0 ? (
              <AmanahEmptyState
                title={debouncedQuery ? t('noMatchTitle') : t('noChannelsTitle')}
                description={debouncedQuery ? t('noMatchDescription') : t('noChannelsDescription')}
                actionLabel={debouncedQuery ? tCommon('clearSearch') : t('discoverContent')}
                onAction={debouncedQuery ? handleClearSearch : undefined}
                actionHref={debouncedQuery ? undefined : '/discover'}
              />
            ) : (
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
                {channels.map((channel, index) => (
                  <BrowseChannelCard
                    key={channel.id}
                    channel={channel}
                    rank={debouncedQuery ? undefined : index + 1}
                    isOwnChannel={!!userId && channel.owner?.id === userId}
                    onResultClick={
                      activeSearch?.key === JSON.stringify([debouncedQuery.trim(), selectedCategory])
                        ? () =>
                            trackSearchResultClicked({
                              query: debouncedQuery.trim(),
                              searchId: activeSearch.id,
                              resultPosition: index + 1,
                              resultContentId: String(channel.id),
                              resultType: 'channel',
                              channelHandle: channel.handle,
                              channelCategory: channel.category,
                            })
                        : undefined
                    }
                  />
                ))}
              </div>
            )}
            <InfiniteScrollTrigger
              hasMore={!!hasNextPage}
              isLoading={isFetchingNextPage}
              onLoadMore={handleLoadMore}
              loadingIndicator={
                <LoadingSkeleton className="w-full">
                  <ChannelGridSkeleton count={4} />
                </LoadingSkeleton>
              }
            />
          </section>
        )}
      </div>
    </div>
  );
}
