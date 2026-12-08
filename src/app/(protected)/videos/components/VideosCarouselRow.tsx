'use client';

import React from 'react';
import { ArrowLeft, ArrowRight } from 'lucide-react';
import { Carousel, CarouselContent, CarouselItem, CarouselNext, CarouselPrevious } from '@/components/ui/carousel';
import { AmanahIcon, AmanahTypography } from '@/components/shared/amanah';
import { VideosGridCard } from './VideosGridCard';
import { ApiVideo } from '../types';

interface VideosCarouselRowProps {
  heading: string;
  videos: ApiVideo[];
}

export function VideosCarouselRow({ heading, videos }: VideosCarouselRowProps) {
  if (!videos || videos.length === 0) return null;

  return (
    <div className="w-full min-w-0 space-y-4">
      {/* Section Title */}
      <AmanahTypography
        as="h2"
        variant="heading"
        className="text-lg font-semibold text-[var(--amanah-text)]">
        {heading}
      </AmanahTypography>

      {/* 3-Column Carousel Row — buttons positioned relative to thumbnail area only */}
      <Carousel
        opts={{
          align: 'start',
          loop: false,
        }}
        className="group relative w-full min-w-0">
        {/* Thumbnail-height sentinel: buttons are anchored inside this div so
            top-1/2 resolves to the centre of the 16:9 image, not the full card
            (thumbnail + title + date text).  pb-2 keeps the bottom shadow visible. */}
        <div className="relative">
          <CarouselContent className="-ml-4 pb-2">
            {videos.map((video) => (
              <CarouselItem key={video.id} className="basis-full pl-4 sm:basis-1/2 lg:basis-1/3">
                <VideosGridCard video={video} />
              </CarouselItem>
            ))}
          </CarouselContent>

          {/* Circular Previous Arrow — centred on the 16:9 thumbnail portion */}
          <CarouselPrevious className="absolute -left-3 top-[28%] z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-md transition-all hover:bg-slate-100 disabled:hidden dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700">
            <AmanahIcon size={20} className="text-current">
              <ArrowLeft />
            </AmanahIcon>
          </CarouselPrevious>

          {/* Circular Next Arrow — centred on the 16:9 thumbnail portion */}
          <CarouselNext className="absolute -right-3 top-[28%] z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full bg-white text-slate-900 shadow-md transition-all hover:bg-slate-100 disabled:hidden dark:bg-slate-800 dark:text-white dark:hover:bg-slate-700">
            <AmanahIcon size={20} className="text-current">
              <ArrowRight />
            </AmanahIcon>
          </CarouselNext>
        </div>
      </Carousel>
    </div>
  );
}
