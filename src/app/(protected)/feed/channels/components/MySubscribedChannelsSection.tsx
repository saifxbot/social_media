'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Compass, Loader2 } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChannelCardSkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';
import { cn } from '@/lib/cn';
import { ChannelSubscribeButton } from './ChannelSubscribeButton';
import { SectionHeading, skeletonKeys } from './DiscoverySection';
import { ChannelAvatar, useCategoryLabel } from './channelDisplay';
import { useSubscribedChannelsOverviewQuery, type SubscribedChannelOverview } from './useChannelDiscoveryQueries';

/** Five channel cards per row on wide screens, fewer as the width shrinks. */
const GRID_CLASS = 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';

/** Two rows of five per category; a "Load more" button reveals the next two rows. */
const PAGE_SIZE = 10;

function CategoryGroup({ category, list }: { category: string; list: SubscribedChannelOverview[] }) {
  const t = useTranslations('channels');
  const tCommon = useTranslations('common');
  const categoryLabel = useCategoryLabel();
  const [visible, setVisible] = useState(PAGE_SIZE);
  const [isRevealing, setIsRevealing] = useState(false);
  const timer = useRef<ReturnType<typeof setTimeout>>();

  useEffect(() => () => clearTimeout(timer.current), []);

  // Reveal the next two rows after a short beat (spinner on the button); the new cards fade in.
  const revealMore = useCallback(() => {
    setIsRevealing(true);
    timer.current = setTimeout(() => {
      setVisible((count) => count + PAGE_SIZE);
      setIsRevealing(false);
    }, 250);
  }, []);
  const shown = list.slice(0, visible);

  return (
    <div className="space-y-3">
      <h3 className="text-base font-semibold text-[var(--amanah-text)]">
        {categoryLabel(category)}{' '}
        <span className="text-sm font-normal text-[var(--amanah-text-muted)]">({list.length})</span>
      </h3>
      <div className={GRID_CLASS}>
        {shown.map((channel) => (
          <div
            key={channel.id}
            className="flex h-full flex-col items-center gap-3 rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] p-4 text-center duration-300 animate-in fade-in slide-in-from-bottom-2">
            <Link href={`/channels/${channel.handle}`} className="flex flex-col items-center gap-2">
              <ChannelAvatar name={channel.name} avatar={channel.avatar} className="h-16 w-16 text-xl" />
              <div className="min-w-0">
                <p className="line-clamp-1 font-semibold text-[var(--amanah-text)]">{channel.name}</p>
                <p className="text-xs text-[var(--amanah-text-muted)]">{categoryLabel(channel.category)}</p>
              </div>
            </Link>
            <span
              className={cn(
                'w-full rounded-lg bg-[var(--amanah-surface-tint)] px-2 py-1.5 text-xs',
                channel.newVideoCount > 0 ? 'text-[var(--amanah-primary)]' : 'text-[var(--amanah-text-muted)]',
              )}>
              {channel.newVideoCount > 0 ? t('newVideoCount', { count: channel.newVideoCount }) : t('noNewVideos')}
            </span>
            <ChannelSubscribeButton handle={channel.handle} isSubscribed className="mt-auto" />
          </div>
        ))}
      </div>
      {list.length > visible && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={revealMore}
            disabled={isRevealing}
            aria-busy={isRevealing}
            className="inline-flex h-10 min-w-[120px] items-center justify-center gap-2 rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-5 text-sm font-semibold text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-surface-raised)] disabled:cursor-wait disabled:opacity-70">
            {isRevealing ? <Loader2 className="h-4 w-4 animate-spin" /> : tCommon('loadMore')}
          </button>
        </div>
      )}
    </div>
  );
}

/** Subscriptions grouped by category, in the same card style as Suggested Channels. */
export function MySubscribedChannelsSection() {
  const t = useTranslations('channels');
  const { data: channels = [], isLoading } = useSubscribedChannelsOverviewQuery();

  const groups = useMemo(() => {
    const byCategory = new Map<string, SubscribedChannelOverview[]>();
    for (const channel of channels) {
      const list = byCategory.get(channel.category) ?? [];
      list.push(channel);
      byCategory.set(channel.category, list);
    }
    // Biggest groups first; channels with new uploads lead inside each group.
    return [...byCategory.entries()]
      .map(([category, list]) => ({
        category,
        list: [...list].sort((a, b) => b.newVideoCount - a.newVideoCount),
      }))
      .sort((a, b) => b.list.length - a.list.length);
  }, [channels]);

  return (
    <section className="space-y-6">
      <SectionHeading title={t('mySubscribedChannelsTitle')} />

      {isLoading ? (
        <div className={GRID_CLASS}>
          {skeletonKeys(5).map((key) => (
            <ChannelCardSkeleton key={key} variant="suggested" />
          ))}
        </div>
      ) : channels.length === 0 ? (
        <div className="rounded-2xl border border-dashed border-[var(--amanah-border)] px-4 py-10 text-center">
          <p className="text-sm font-medium text-[var(--amanah-text-muted)]">{t('noSubscribedChannels')}</p>
          <Link
            href="/channels"
            className="mt-4 inline-flex h-10 items-center gap-2 rounded-full bg-[var(--amanah-primary)] px-5 text-sm font-semibold text-white transition-opacity hover:opacity-90">
            <Compass className="h-4 w-4" />
            {t('discoverChannelsCta')}
          </Link>
        </div>
      ) : (
        groups.map(({ category, list }) => <CategoryGroup key={category} category={category} list={list} />)
      )}
    </section>
  );
}
