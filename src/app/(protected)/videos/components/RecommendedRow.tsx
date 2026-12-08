'use client';

import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { CarouselItem } from '@/components/ui/carousel';
import { CarouselWithHeading } from '@/components/videos/CarouselWithHeading';
import { VideoCard } from '@/components/videos/VideoCard';
import { getVideoListing } from '@/lib/client_data_fetching/getVideoListing';
import { VideoShortsRowSkeleton } from '@/components/shared/loading/VideosPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';

export function RecommendedRow() {
  const t = useTranslations('videos');
  const { data, isPending } = useQuery({
    queryKey: ['video-listing', 'preview', 'SHORT'],
    queryFn: async ({ signal }) => (await getVideoListing({ type: 'SHORT', signal })).videos,
    staleTime: 5 * 60 * 1000,
    retry: 1,
  });

  const videos = data ?? [];

  if (!isPending && videos.length === 0) return null;

  if (isPending) {
    return (
      <LoadingSkeleton>
        <VideoShortsRowSkeleton />
      </LoadingSkeleton>
    );
  }

  return (
    <CarouselWithHeading heading={t('shorts')}>
      {videos.map((video) => (
        <CarouselItem key={video.id} className="basis-1/3 sm:basis-1/4 md:basis-1/5 lg:basis-1/6">
          <VideoCard video={video} variant="shorts" />
        </CarouselItem>
      ))}
    </CarouselWithHeading>
  );
}
