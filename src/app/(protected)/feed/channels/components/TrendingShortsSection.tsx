'use client';

import { useTranslations } from 'next-intl';
import { CarouselItem } from '@/components/ui/carousel';
import { VideoCard } from '@/components/videos/VideoCard';
import { ShortsCardSkeleton } from '@/components/videos/VideoSkeleton';
import { useVideoCategoryQuery } from '@/app/(protected)/videos/quries/useVideoCategoryQuery';
import type { ApiVideo } from '@/app/(protected)/videos/types';
import { CarouselSection, SectionEmpty, skeletonKeys } from './DiscoverySection';

const ITEM_CLASS = 'basis-1/2 pl-4 sm:basis-1/3 md:basis-1/4 lg:basis-1/5 xl:basis-1/6';

export function TrendingShortsSection() {
  const t = useTranslations('channels');
  const { data, isLoading } = useVideoCategoryQuery({ filter: 'trending', limit: 12, type: 'SHORT' });
  const shorts: ApiVideo[] = data?.videos ?? [];

  return (
    <CarouselSection title={t('trendingShorts')} subtitle={t('trendingShortsSubtitle')}>
      {isLoading ? (
        skeletonKeys(6).map((key) => (
          <CarouselItem key={key} className={ITEM_CLASS}>
            <ShortsCardSkeleton />
          </CarouselItem>
        ))
      ) : shorts.length === 0 ? (
        <CarouselItem className="basis-full pl-4">
          <SectionEmpty message={t('noTrendingShorts')} />
        </CarouselItem>
      ) : (
        shorts.map((short) => (
          <CarouselItem key={short.id} className={ITEM_CLASS}>
            <VideoCard video={short} variant="shorts" />
          </CarouselItem>
        ))
      )}
    </CarouselSection>
  );
}
