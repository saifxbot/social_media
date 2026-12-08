'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { Flame } from 'lucide-react';
import { CarouselItem } from '@/components/ui/carousel';
import { cn } from '@/lib/cn';
import { ChannelSubscribeButton } from './ChannelSubscribeButton';
import { CarouselSection, SectionEmpty, skeletonKeys } from './DiscoverySection';
import { ChannelAvatar, getCategoryStyle, useCategoryLabel, useCompactNumber } from './channelDisplay';
import { useTrendingChannelsQuery } from './useChannelDiscoveryQueries';
import { ChannelCardSkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';

const ITEM_CLASS = 'basis-[240px] pl-4 sm:basis-1/2 md:basis-1/3 xl:basis-1/5';

/** `hideSubscribed` leaves out channels the viewer already subscribes to (used on the Discover page). */
export function TrendingChannelsSection({ hideSubscribed = false }: { hideSubscribed?: boolean }) {
  const t = useTranslations('channels');
  const categoryLabel = useCategoryLabel();
  const compact = useCompactNumber();
  const { data: allChannels = [], isLoading } = useTrendingChannelsQuery();
  const channels = hideSubscribed ? allChannels.filter((channel) => !channel.isSubscribedByMe) : allChannels;

  return (
    <CarouselSection title={t('trendingChannelsTitle')} subtitle={t('trendingChannelsSubtitle')}>
      {isLoading ? (
        skeletonKeys(5).map((key) => (
          <CarouselItem key={key} className={ITEM_CLASS}>
            <ChannelCardSkeleton variant="trending" />
          </CarouselItem>
        ))
      ) : channels.length === 0 ? (
        <CarouselItem className="basis-full pl-4">
          <SectionEmpty message={t('noTrendingChannels')} />
        </CarouselItem>
      ) : (
        channels.map((channel) => {
          const style = getCategoryStyle(channel.category);
          const CategoryIcon = style.icon;
          return (
            <CarouselItem key={channel.id} className={ITEM_CLASS}>
              <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)]">
                <Link
                  href={`/channels/${channel.handle}`}
                  className={cn('relative flex h-[72px] items-center justify-center', style.tint)}>
                  <span className="absolute left-3 top-3 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-900 shadow-sm">
                    #{channel.rank}
                  </span>
                  <CategoryIcon className={cn('h-8 w-8', style.ink)} strokeWidth={1.5} />
                </Link>
                <div className="flex flex-1 flex-col gap-2 px-4 pb-4">
                  <ChannelAvatar
                    name={channel.name}
                    avatar={channel.avatar}
                    className="relative z-10 -mt-5 h-11 w-11 border-2 border-[var(--amanah-surface)] text-sm"
                  />
                  <Link href={`/channels/${channel.handle}`} className="min-w-0">
                    <p className="line-clamp-1 font-semibold text-[var(--amanah-text)]">{channel.name}</p>
                    <p className="text-xs text-[var(--amanah-text-muted)]">
                      {categoryLabel(channel.category)} ·{' '}
                      {t('subscriberCount', { count: compact(channel.subscriberCount) })}
                    </p>
                  </Link>
                  <p className="flex items-center gap-1 text-xs font-medium text-orange-600 dark:text-orange-400">
                    <Flame className="h-3.5 w-3.5" />
                    {t('trendingVideoCount', { count: channel.trendingVideoCount })}
                  </p>
                  {!channel.isOwnChannel && (
                    <ChannelSubscribeButton
                      handle={channel.handle}
                      isSubscribed={channel.isSubscribedByMe}
                      className="mt-auto"
                    />
                  )}
                </div>
              </div>
            </CarouselItem>
          );
        })
      )}
    </CarouselSection>
  );
}
