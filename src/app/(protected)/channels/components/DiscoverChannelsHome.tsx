'use client';

import { useCallback, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { ChannelGridSkeleton } from '@/components/shared/loading/ChannelsPageSkeleton';
import { LoadingSkeleton } from '@/components/shared/loading/LoadingSkeleton';
import { TrendingChannelsSection } from '@/app/(protected)/feed/channels/components/TrendingChannelsSection';
import {
  CHANNEL_GRID_CLASS,
  SectionEmpty,
  SectionHeading,
} from '@/app/(protected)/feed/channels/components/DiscoverySection';
import { useCategoryLabel } from '@/app/(protected)/feed/channels/components/channelDisplay';
import { BrowseChannelCard, type BrowseChannel } from './BrowseChannelCard';

const PAGE_SIZE = 10;

interface CategoryGroup {
  category: string;
  total: number;
  channels: BrowseChannel[];
}

/** Popular channels, trending channels, then every category with its own "Show more". */
export function DiscoverChannelsHome() {
  const t = useTranslations('channels');
  const { data: session } = useSession();
  const userId = session?.user?.id ?? null;

  const { data: popular = [], isLoading: popularLoading } = useQuery<BrowseChannel[]>({
    queryKey: ['discover-channels', 'popular'],
    queryFn: async () => {
      const res = await fetch(`/api/channels?sort=popular&excludeSubscribed=true&limit=${PAGE_SIZE}`);
      if (!res.ok) throw new Error('Failed to load channels');
      return (await res.json()).channels ?? [];
    },
    staleTime: 60_000,
  });

  const { data: groups = [], isLoading: groupsLoading } = useQuery<CategoryGroup[]>({
    queryKey: ['discover-channels', 'by-category'],
    queryFn: async () => {
      const res = await fetch(`/api/channels/by-category?limit=${PAGE_SIZE}`);
      if (!res.ok) throw new Error('Failed to load channels');
      return (await res.json()).categories ?? [];
    },
    staleTime: 60_000,
  });

  return (
    <div className="space-y-10 [&>*+*]:border-t [&>*+*]:border-[var(--amanah-border)] [&>*+*]:pt-8">
      <section className="space-y-4">
        <SectionHeading title={t('popularChannelsTitle')} />
        {popularLoading ? (
          <LoadingSkeleton>
            <ChannelGridSkeleton />
          </LoadingSkeleton>
        ) : popular.length === 0 ? (
          <SectionEmpty message={t('noChannelsDescription')} />
        ) : (
          <div className={CHANNEL_GRID_CLASS}>
            {popular.map((channel, index) => (
              <BrowseChannelCard
                key={channel.id}
                channel={channel}
                rank={index + 1}
                isOwnChannel={!!userId && channel.owner?.id === userId}
              />
            ))}
          </div>
        )}
      </section>

      <TrendingChannelsSection hideSubscribed />

      {groupsLoading ? (
        <LoadingSkeleton>
          <ChannelGridSkeleton />
        </LoadingSkeleton>
      ) : (
        groups.map((group) => <CategorySection key={group.category} group={group} userId={userId} />)
      )}
    </div>
  );
}

/** One category: its first channels, and a "Show more" button that appends the next page. */
function CategorySection({ group, userId }: { group: CategoryGroup; userId: string | null }) {
  const tCommon = useTranslations('common');
  const categoryLabel = useCategoryLabel();
  const [channels, setChannels] = useState(group.channels);
  const [page, setPage] = useState(1);
  const [isLoading, setIsLoading] = useState(false);

  const showMore = useCallback(async () => {
    setIsLoading(true);
    try {
      const next = page + 1;
      const params = new URLSearchParams({
        sort: 'popular',
        excludeSubscribed: 'true',
        category: group.category,
        page: String(next),
        limit: String(PAGE_SIZE),
      });
      const res = await fetch(`/api/channels?${params.toString()}`);
      if (!res.ok) return;
      const data = (await res.json()) as { channels: BrowseChannel[] };
      setChannels((prev) => {
        const seen = new Set(prev.map((channel) => channel.id));
        return [...prev, ...data.channels.filter((channel) => !seen.has(channel.id))];
      });
      setPage(next);
    } finally {
      setIsLoading(false);
    }
  }, [group.category, page]);

  return (
    <section className="space-y-4">
      <SectionHeading title={`${categoryLabel(group.category)} (${group.total})`} />
      <div className={CHANNEL_GRID_CLASS}>
        {channels.map((channel) => (
          <div key={channel.id} className="duration-300 animate-in fade-in">
            <BrowseChannelCard channel={channel} isOwnChannel={!!userId && channel.owner?.id === userId} />
          </div>
        ))}
      </div>
      {channels.length < group.total && (
        <div className="flex justify-center">
          <button
            type="button"
            onClick={showMore}
            disabled={isLoading}
            aria-busy={isLoading}
            className="inline-flex h-10 min-w-[120px] items-center justify-center gap-2 rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-5 text-sm font-semibold text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-surface-raised)] disabled:cursor-wait disabled:opacity-70">
            {isLoading ? <Loader2 className="h-4 w-4 animate-spin" /> : tCommon('showMore')}
          </button>
        </div>
      )}
    </section>
  );
}
