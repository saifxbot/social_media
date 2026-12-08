'use client';

import { useInfiniteQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import { VideoCard } from '@/components/videos/VideoCard';
import {
  getNextVideoListingPage,
  getVideoListing,
  type VideoListingType,
} from '@/lib/client_data_fetching/getVideoListing';
import { VideoListingSkeleton, VIDEO_LISTING_GRID, SHORTS_LISTING_GRID } from './VideoListingSkeleton';

export function VideoListing({
  type,
  search,
  category = 'ALL',
  showHeading = true,
}: {
  type: VideoListingType;
  search: string;
  category?: string;
  showHeading?: boolean;
}) {
  const t = useTranslations('common');
  const tv = useTranslations('videos');
  const { data, isPending, isError, refetch, fetchNextPage, hasNextPage, isFetchingNextPage } = useInfiniteQuery({
    queryKey: ['video-listing', type, search, category],
    initialPageParam: 1,
    queryFn: ({ pageParam, signal }) => getVideoListing({ type, search, category, page: pageParam, limit: 24, signal }),
    getNextPageParam: getNextVideoListingPage,
  });
  const videos = Array.from(
    new Map(data?.pages.flatMap((page) => page.videos).map((video) => [video.id, video])).values(),
  );

  return (
    <section className="space-y-4" aria-busy={isPending || isFetchingNextPage}>
      {showHeading && <h2 className="text-lg font-semibold">{type === 'SHORT' ? tv('shorts') : t('videos')}</h2>}
      {!isPending && !isError && videos.length === 0 && <p>{tv('noVideosYet')}</p>}
      {isPending ? (
        <VideoListingSkeleton type={type} />
      ) : (
        <div className={type === 'SHORT' ? SHORTS_LISTING_GRID : VIDEO_LISTING_GRID}>
          {videos.map((video) => (
            <VideoCard key={video.id} video={video} variant={type === 'SHORT' ? 'shorts' : undefined} />
          ))}
        </div>
      )}
      {isError && (
        <div role="alert" className="space-y-2">
          <p>{t('networkError')}</p>
          <button
            type="button"
            className="rounded-lg border px-4 py-2"
            onClick={() => (data ? fetchNextPage() : refetch())}>
            {tv('retry')}
          </button>
        </div>
      )}
      <InfiniteScrollTrigger
        hasMore={!!hasNextPage && !isError}
        isLoading={isFetchingNextPage}
        onLoadMore={fetchNextPage}
        loadingIndicator={<VideoListingSkeleton type={type} count={type === 'SHORT' ? 4 : 3} />}
      />
    </section>
  );
}
