'use client';

import { useState, useEffect, useRef } from 'react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { DashboardNavbar } from '@/components/shared/dashboard/DashboardNavbar';
import { ThemeSwitch } from '@/components/shared/misc';
import {
  MessageButton,
  NotificationBellButton,
  ProfileIconDropdown,
  SettingsButton,
  SupportButton,
} from '@/components/shared/layouts';
import { DiscoverPostModal } from '@/components/discovery/DiscoverPostModal';
import { VideoCard } from '@/components/videos/VideoCard';
import { VideoCardSkeleton } from '@/components/videos/VideoSkeleton';
import { useVideoCategoryQuery } from '@/app/(protected)/videos/quries/useVideoCategoryQuery';
import { ApiVideo } from '@/app/(protected)/videos/types';
import { Search, X } from 'lucide-react';
import Link from 'next/link';
import { useSubscribedChannelsQuery } from '@/features/channels/hooks/useSubscribedChannelsQuery';
import { useQuery } from '@tanstack/react-query';
import { ChannelsDiscoveryView } from './components/ChannelsDiscoveryView';
import { ChannelsDiscoverySkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import { useSearchTracking } from '@/hooks/useSearchTracking';

export default function SubscribedChannelsPage() {
  const { data: session } = useSession();
  const { trackSearchPerformed, trackSearchResultImpression, trackSearchResultClicked } = useSearchTracking({
    userId: session?.user?.id ?? null,
    context: 'feed_channels_page',
  });
  const lastTrackedSearch = useRef<string | null>(null);
  const trackedImpressions = useRef(new Set<string>());
  const [activeSearch, setActiveSearch] = useState<{ query: string; id: string } | null>(null);
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const navIcons = (
    <>
      <SettingsButton />
      <SupportButton />
      <NotificationBellButton />
      <MessageButton />
      <ThemeSwitch />
      <ProfileIconDropdown />
    </>
  );

  // Search states
  const [searchQuery, setSearchQuery] = useState('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState('');

  useEffect(() => {
    const handler = setTimeout(() => {
      setDebouncedSearchQuery(searchQuery);
    }, 300);
    return () => clearTimeout(handler);
  }, [searchQuery]);

  // Helper to resolve channel avatar URLs
  const getChannelImageUrl = (path: string | null | undefined): string | null => {
    if (!path) return null;
    if (path.startsWith('http://') || path.startsWith('https://') || path.startsWith('/') || path.startsWith('data:')) {
      return path;
    }
    return `/uploads/channels/${path}`;
  };

  // Fetch subscribed channels for local filtering
  const { data: channels = [], isPending: isSubscriptionsPending } = useSubscribedChannelsQuery();

  // Search matching videos in channels
  const {
    data: searchData,
    isLoading: isSearchLoading,
    isSuccess: isVideoSearchSuccess,
  } = useVideoCategoryQuery({
    filter: 'subscribed_latest',
    limit: 16,
    search: debouncedSearchQuery,
    enabled: !!debouncedSearchQuery.trim(),
  });

  const searchVideos: ApiVideo[] = searchData?.videos ?? [];

  // Search matching channels in the database (all active channels)
  const {
    data: channelsSearchData,
    isLoading: isChannelsSearchLoading,
    isSuccess: isChannelSearchSuccess,
  } = useQuery({
    queryKey: ['channels-search', debouncedSearchQuery],
    queryFn: async () => {
      const res = await fetch(`/api/channels?query=${encodeURIComponent(debouncedSearchQuery)}&limit=12`);
      if (!res.ok) throw new Error('Failed to search channels');
      return res.json();
    },
    enabled: !!debouncedSearchQuery.trim(),
  });

  const searchedChannels = channelsSearchData?.channels ?? [];

  useEffect(() => {
    const query = debouncedSearchQuery.trim();
    if (!query) {
      lastTrackedSearch.current = null;
      setActiveSearch(null);
      return;
    }
    if (!isVideoSearchSuccess || !isChannelSearchSuccess || !searchData || !channelsSearchData) return;
    if (lastTrackedSearch.current === query) return;
    const channelCount = channelsSearchData.pagination?.total;
    if (typeof channelCount !== 'number' || !Number.isSafeInteger(channelCount) || channelCount < 0) return;
    if (!Array.isArray(searchData.videos)) return;
    // The video API only returns one page; zero versus nonzero remains exact.
    const resultCount = channelCount + searchData.videos.length;
    lastTrackedSearch.current = query;
    trackedImpressions.current.clear();
    const id = trackSearchPerformed({ query, resultCount, searchType: 'all', categoryFilter: 'ALL' });
    setActiveSearch({ query, id });
  }, [
    debouncedSearchQuery,
    isVideoSearchSuccess,
    isChannelSearchSuccess,
    searchData,
    channelsSearchData,
    trackSearchPerformed,
  ]);

  useEffect(() => {
    if (!activeSearch || activeSearch.query !== debouncedSearchQuery.trim()) return;
    const results = [
      ...searchedChannels.map((channel: { id: string | number }) => ({
        type: 'channel' as const,
        id: String(channel.id),
      })),
      ...searchVideos.map((video) => ({ type: 'video' as const, id: String(video.id) })),
    ];
    results.forEach((result, index) => {
      const impressionKey = `${activeSearch.id}:${result.type}:${result.id}`;
      if (trackedImpressions.current.has(impressionKey)) return;
      trackedImpressions.current.add(impressionKey);
      trackSearchResultImpression({
        searchId: activeSearch.id,
        resultPosition: index + 1,
        resultContentId: result.id,
        resultType: result.type,
      });
    });
  }, [activeSearch, debouncedSearchQuery, searchedChannels, searchVideos, trackSearchResultImpression]);

  return (
    <div className="flex w-full max-w-full flex-col md:max-w-[calc(100vw-280px)] lg:max-w-[calc(100vw-300px)] xl:max-w-[calc(100vw-320px)]">
      <DashboardNavbar
        title={t('pageTitle')}
        actions={
          <div className="relative w-full max-w-md">
            <Search className="absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
            <input
              type="text"
              placeholder={t('searchPlaceholder')}
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              className="h-10 w-full rounded-full border border-border/40 bg-card pl-10 pr-10 text-sm text-foreground placeholder-muted-foreground shadow-sm transition-all hover:bg-accent/5 focus:border-primary focus:outline-none focus:ring-2 focus:ring-primary/20"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                className="absolute right-3.5 top-1/2 -translate-y-1/2 rounded-full p-0.5 text-muted-foreground transition hover:bg-accent hover:text-foreground"
                aria-label={tCommon('clearSearch')}>
                <X className="h-4 w-4" />
              </button>
            )}
          </div>
        }
        trailing={navIcons}
      />
      <div className="flex flex-col gap-4 p-6 lg:flex-row lg:items-start">
        {/* Main Feed Content */}
        <div className="min-w-0 flex-1 space-y-8 overflow-hidden">
          {debouncedSearchQuery.trim() ? (
            <div className="space-y-10 pt-4">
              {/* 1. Matching Channels */}
              {(isChannelsSearchLoading || searchedChannels.length > 0) && (
                <div className="space-y-4">
                  <h2 className="text-base font-semibold text-foreground">{t('matchingChannels')}</h2>
                  <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 md:grid-cols-3 lg:grid-cols-4">
                    {isChannelsSearchLoading
                      ? Array.from({ length: 4 }).map((_, i) => (
                          <div
                            key={i}
                            className="flex animate-pulse items-center gap-3 rounded-2xl border border-border/40 bg-card p-3.5">
                            <div className="h-10 w-10 shrink-0 rounded-full bg-muted" />
                            <div className="min-w-0 flex-1 space-y-2">
                              <div className="h-3 w-2/3 rounded bg-muted" />
                              <div className="h-2 w-1/2 rounded bg-muted" />
                            </div>
                          </div>
                        ))
                      : searchedChannels.map((channel: any) => (
                          <Link
                            key={channel.id}
                            href={`/channels/${channel.handle}`}
                            onClick={
                              activeSearch?.query === debouncedSearchQuery.trim()
                                ? () =>
                                    trackSearchResultClicked({
                                      query: activeSearch.query,
                                      searchId: activeSearch.id,
                                      resultPosition: searchedChannels.indexOf(channel) + 1,
                                      resultContentId: String(channel.id),
                                      resultType: 'channel',
                                      channelHandle: channel.handle,
                                      channelCategory: channel.category,
                                    })
                                : undefined
                            }
                            className="group flex items-center gap-3 rounded-2xl border border-border/40 bg-card p-3.5 shadow-sm transition hover:bg-accent/5">
                            <div className="flex h-10 w-10 shrink-0 items-center justify-center overflow-hidden rounded-full border border-border/30 bg-primary/10 text-xs font-bold text-primary">
                              {channel.avatar ? (
                                <img
                                  src={getChannelImageUrl(channel.avatar) || undefined}
                                  alt={channel.name}
                                  className="h-full w-full object-cover"
                                />
                              ) : (
                                channel.name[0].toUpperCase()
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="truncate text-sm font-semibold text-foreground transition-colors group-hover:text-primary">
                                {channel.name}
                              </p>
                              <p className="truncate text-xs text-muted-foreground">@{channel.handle}</p>
                            </div>
                          </Link>
                        ))}
                  </div>
                </div>
              )}

              {/* 2. Matching Videos */}
              <div className="space-y-4">
                <h2 className="text-base font-semibold text-foreground">{t('matchingVideos')}</h2>
                {isSearchLoading ? (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {Array.from({ length: 4 }).map((_, i) => (
                      <VideoCardSkeleton key={i} />
                    ))}
                  </div>
                ) : searchVideos.length === 0 ? (
                  <div className="rounded-2xl border border-dashed border-border/60 bg-muted/5 py-12 text-center">
                    <p className="text-sm font-medium text-muted-foreground">
                      {t('noVideosMatchQuery', { query: debouncedSearchQuery })}
                    </p>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4">
                    {searchVideos.map((video, index) => (
                      <div key={video.id} className="w-full">
                        <VideoCard
                          video={video}
                          onResultOpen={
                            activeSearch?.query === debouncedSearchQuery.trim()
                              ? () =>
                                  trackSearchResultClicked({
                                    query: activeSearch.query,
                                    searchId: activeSearch.id,
                                    resultPosition: searchedChannels.length + index + 1,
                                    resultContentId: String(video.id),
                                    resultType: 'video',
                                  })
                              : undefined
                          }
                        />
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* 3. Global No Results State */}
              {searchedChannels.length === 0 &&
                searchVideos.length === 0 &&
                !isChannelsSearchLoading &&
                !isSearchLoading && (
                  <div className="rounded-2xl border border-dashed border-border/60 bg-muted/10 py-16 text-center">
                    <p className="text-sm font-medium text-muted-foreground">
                      {t('noChannelsOrVideosMatch', { query: debouncedSearchQuery })}
                    </p>
                    <p className="mt-1 text-xs text-muted-foreground/80">{t('tryDifferentKeywords')}</p>
                  </div>
                )}
            </div>
          ) : isSubscriptionsPending ? (
            <LoadingSkeleton>
              <ChannelsDiscoverySkeleton />
            </LoadingSkeleton>
          ) : (
            <ChannelsDiscoveryView hasSubscriptions={channels.length > 0} />
          )}
        </div>
      </div>

      {/* Modal for viewing post details */}
      <DiscoverPostModal />
    </div>
  );
}
