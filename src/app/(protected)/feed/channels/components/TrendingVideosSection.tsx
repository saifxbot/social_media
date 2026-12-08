'use client';

import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import { useCallback } from 'react';
import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { VideoCard } from '@/components/videos/VideoCard';
import { VideoCardSkeleton } from '@/components/videos/VideoSkeleton';
import type { ApiVideo } from '@/app/(protected)/videos/types';
import { SectionEmpty, SectionHeading, skeletonKeys } from './DiscoverySection';

// 5 rows of the 3-column desktop grid per page.
const PAGE_SIZE = 15;

interface VideosPage {
  videos: ApiVideo[];
  pagination: { page: number; hasMore: boolean };
}

export function TrendingVideosSection() {
  const t = useTranslations('channels');
  const { data, isLoading, isFetchingNextPage, hasNextPage, fetchNextPage } = useInfiniteQuery<VideosPage>({
    // Starts with 'videos' so subscribe/like invalidations refresh it too.
    queryKey: ['videos', 'trending-grid', PAGE_SIZE],
    initialPageParam: 1,
    queryFn: async ({ pageParam }) => {
      const params = new URLSearchParams({
        filter: 'trending',
        type: 'VIDEO',
        limit: String(PAGE_SIZE),
        page: String(pageParam),
      });
      const res = await fetch(`/api/videos?${params}`);
      if (!res.ok) throw new Error('Failed to load trending videos');
      return res.json();
    },
    getNextPageParam: (last) => (last.pagination?.hasMore ? last.pagination.page + 1 : undefined),
    staleTime: 60_000,
  });

  const handleShowMore = useCallback(() => fetchNextPage(), [fetchNextPage]);

  const videos = data?.pages.flatMap((p) => p.videos) ?? [];

  return (
    <section className="min-w-0 space-y-4">
      <SectionHeading title={t('trendingVideos')} subtitle={t('trendingVideosSubtitle')} />
      {isLoading ? (
        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {skeletonKeys(6).map((key) => (
            <VideoCardSkeleton key={key} />
          ))}
        </div>
      ) : videos.length === 0 ? (
        <SectionEmpty message={t('noTrendingVideos')} />
      ) : (
        <>
          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
            {videos.map((video) => (
              <VideoCard key={video.id} video={video} />
            ))}
          </div>
          <InfiniteScrollTrigger hasMore={!!hasNextPage} isLoading={isFetchingNextPage} onLoadMore={handleShowMore} />
        </>
      )}
    </section>
  );
}
