'use client';

import { useRef, useEffect, useState } from 'react';
import { CarouselItem } from '@/components/ui/carousel';
import { CarouselWithHeading } from '@/components/videos/CarouselWithHeading';
import { VideoCard } from '@/components/videos/VideoCard';
import { AmanahShortsCard, AmanahVideoCard } from '@/components/shared/amanah';
import { useVideoCategoryQuery } from '../quries/useVideoCategoryQuery';
import { ApiVideo } from '../types';
import { AmanahSkeleton } from '@/components/shared/amanah';

interface VideoCategoryRowProps {
  category?: string;
  filter?: 'trending' | 'latest';
  limit?: number;
  heading: string;
  type?: string;
}

export function VideoCategoryRow({ category, filter, limit = 10, heading, type }: VideoCategoryRowProps) {
  const ref = useRef<HTMLDivElement>(null);
  const [hasEntered, setHasEntered] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return undefined;
    const observer = new IntersectionObserver(
      ([entry]) => {
        if (entry.isIntersecting) {
          setHasEntered(true);
          observer.disconnect();
        }
      },
      { rootMargin: '200px' },
    );
    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  const { data, isLoading } = useVideoCategoryQuery({ category, filter, limit, type, enabled: hasEntered });
  const videos: ApiVideo[] = data?.videos ?? [];
  const isShorts = type === 'SHORT';

  // Don't render the row at all once loaded and empty
  if (hasEntered && !isLoading && videos.length === 0) return null;

  return (
    <div ref={ref} className="w-full min-w-0 overflow-hidden">
      {isLoading || !hasEntered ? (
        <div className="space-y-3">
          <AmanahSkeleton className="h-5 w-40 rounded-lg" />
          <div className="flex gap-4 overflow-hidden">
            {(isShorts
              ? ['short-one', 'short-two', 'short-three', 'short-four', 'short-five', 'short-six']
              : ['video-one', 'video-two', 'video-three']
            ).map((skeletonId) => (
              <div
                key={skeletonId}
                className={isShorts ? 'shrink-0 grow-0 basis-1/3 sm:basis-1/4 md:basis-1/5 lg:basis-1/6' : 'flex-1'}>
                {isShorts ? (
                  <AmanahShortsCard loading title="Loading short" />
                ) : (
                  <AmanahVideoCard loading title="Loading video" />
                )}
              </div>
            ))}
          </div>
        </div>
      ) : (
        <CarouselWithHeading heading={heading}>
          {videos.map((video) => (
            <CarouselItem
              key={video.id}
              className={
                isShorts
                  ? 'basis-1/3 sm:basis-1/4 md:basis-1/5 lg:basis-1/6'
                  : 'basis-full sm:basis-1/2 lg:basis-1/3'
              }>
              <VideoCard video={video} variant={isShorts ? 'shorts' : 'default'} />
            </CarouselItem>
          ))}
        </CarouselWithHeading>
      )}
    </div>
  );
}
