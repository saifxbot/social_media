'use client';

import React, { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import Link from 'next/link';
import { getVideoListing } from '@/lib/client_data_fetching/getVideoListing';
import { VideoCard } from '@/components/videos/VideoCard';
import { FeedShortsSkeleton } from '@/components/shared/loading/FeedPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';

export function FeedShortsRow() {
  const t = useTranslations('feed');
  const rowRef = useRef<HTMLDivElement>(null);
  const [isNearViewport, setIsNearViewport] = useState(false);
  const { data: shorts = [], isPending } = useQuery({
    queryKey: ['video-listing', 'preview', 'SHORT'],
    queryFn: async ({ signal }) => (await getVideoListing({ type: 'SHORT', signal })).videos,
    enabled: isNearViewport,
    staleTime: 5 * 60 * 1000,
    gcTime: 15 * 60 * 1000,
    refetchOnWindowFocus: false,
    retry: 1,
  });

  useEffect(() => {
    const row = rowRef.current;
    if (!row) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        if (!entry.isIntersecting) return;

        setIsNearViewport(true);
        observer.disconnect();
      },
      { rootMargin: '300px 0px' },
    );

    observer.observe(row);
    return () => observer.disconnect();
  }, []);

  if (!isPending && isNearViewport && shorts.length === 0) return null;

  return (
    <div ref={rowRef} className="mb-4 min-w-0" aria-label={t('shorts')} role="region">
      <div className="mb-3 flex items-center justify-between gap-3">
        <h2 className="text-sm font-semibold">{t('shorts')}</h2>
        <Link href="/videos?view=all&type=SHORT" className="text-sm font-semibold text-primary hover:underline">
          {t('seeAll')}
        </Link>
      </div>
      {isPending ? (
        <LoadingSkeleton>
          <FeedShortsSkeleton />
        </LoadingSkeleton>
      ) : (
        <Carousel
          opts={{
            align: 'start',
          }}
          className="group relative w-full min-w-0">
          <CarouselContent className="-ml-3">
            {shorts.map((v) => (
              <CarouselItem key={v.id} className="basis-[124px] pl-3 sm:basis-[132px]">
                <VideoCard video={v} variant="shorts" story />
              </CarouselItem>
            ))}
          </CarouselContent>
          <CarouselPrevious className="hover-carousel-btn absolute left-2 top-1/2 z-10 h-9 w-9 -translate-y-1/2" />
          <CarouselNext className="hover-carousel-btn absolute right-2 top-1/2 z-10 h-9 w-9 -translate-y-1/2" />
        </Carousel>
      )}
    </div>
  );
}
