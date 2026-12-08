'use client';

import { useCallback, useState } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChannelSubscribeButton } from './ChannelSubscribeButton';
import { CHANNEL_GRID_CLASS, SectionEmpty, SectionHeading, SectionMoreLink, skeletonKeys } from './DiscoverySection';
import { ChannelAvatar, useCategoryLabel, useCompactNumber } from './channelDisplay';
import { useSuggestedChannelsQuery } from './useChannelDiscoveryQueries';
import InfiniteScrollTrigger from '@/components/shared/misc/InfiniteScrollTrigger';
import { ChannelCardSkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';

/** Two rows of five to start; scrolling to the bottom reveals two more rows (fetching more when needed). */
const PAGE_SIZE = 10;
const INITIAL_FETCH = 20;
const MAX_FETCH = 50; // the API's cap

/** `personalized` switches the title for users who already follow channels. */
export function SuggestedChannelsSection({ personalized = false }: { personalized?: boolean }) {
  const t = useTranslations('channels');
  const categoryLabel = useCategoryLabel();
  const compact = useCompactNumber();
  const [fetchLimit, setFetchLimit] = useState(INITIAL_FETCH);
  const { data: channels = [], isLoading, isFetching } = useSuggestedChannelsQuery(fetchLimit);
  const [visible, setVisible] = useState(PAGE_SIZE);

  // More are available if some are fetched but hidden, or the last fetch was full and can grow.
  const hasMore = channels.length > visible || (channels.length >= fetchLimit && fetchLimit < MAX_FETCH);
  const loadMore = useCallback(() => {
    if (channels.length > visible) setVisible((count) => count + PAGE_SIZE);
    else setFetchLimit((limit) => Math.min(limit + PAGE_SIZE, MAX_FETCH));
  }, [channels.length, visible]);

  return (
    <section className="min-w-0 space-y-4">
      <SectionHeading
        title={personalized ? t('suggestedChannelsTitleShort') : t('suggestedChannelsTitle')}
        actions={<SectionMoreLink href="/channels">{t('browseMoreChannels')}</SectionMoreLink>}
      />
      {isLoading ? (
        <div className={CHANNEL_GRID_CLASS}>
          {skeletonKeys(5).map((key) => (
            <ChannelCardSkeleton key={key} variant="suggested" />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <SectionEmpty message={t('noSuggestedChannels')} />
      ) : (
        <>
          <div className={CHANNEL_GRID_CLASS}>
            {channels.slice(0, visible).map((channel) => {
              const category = categoryLabel(channel.category);
              return (
                <div
                  key={channel.id}
                  className="flex h-full flex-col items-center gap-3 rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-4 text-center">
                  <Link href={`/channels/${channel.handle}`} className="flex flex-col items-center gap-2">
                    <ChannelAvatar name={channel.name} avatar={channel.avatar} className="h-16 w-16 text-xl" />
                    <div className="min-w-0">
                      <p className="line-clamp-1 font-semibold text-[var(--amanah-text)]">{channel.name}</p>
                      <p className="text-xs text-[var(--amanah-text-muted)]">
                        {category} · {t('subscriberCount', { count: compact(channel.subscriberCount) })}
                      </p>
                    </div>
                  </Link>
                  <span className="w-full rounded-lg bg-[var(--amanah-surface-tint)] px-2 py-1.5 text-xs text-[var(--amanah-primary)]">
                    {channel.reason.type === 'similar'
                      ? t('becauseYouFollow', { channel: channel.reason.channelName })
                      : t('popularIn', { category })}
                  </span>
                  <ChannelSubscribeButton
                    handle={channel.handle}
                    isSubscribed={channel.isSubscribedByMe}
                    className="mt-auto"
                  />
                </div>
              );
            })}
          </div>
          <InfiniteScrollTrigger hasMore={hasMore} isLoading={isFetching} onLoadMore={loadMore} />
        </>
      )}
    </section>
  );
}
