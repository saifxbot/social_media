'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { getChannelImageUrl } from '@/components/channel/utils';
import { ChannelBannerFallback } from '@/components/channel/ChannelBannerFallback';
import { cn } from '@/lib/cn';
import { ChannelSubscribeButton } from '@/app/(protected)/feed/channels/components/ChannelSubscribeButton';
import { ChannelAvatar, useCompactNumber } from '@/app/(protected)/feed/channels/components/channelDisplay';

export interface BrowseChannel {
  id: number;
  name: string;
  handle: string;
  category: string;
  avatar: string | null;
  banner: string | null;
  subscriberCount: number;
  videoCount: number;
  isSubscribedByMe: boolean;
  owner: { id: string } | null;
}

export function BrowseChannelCard({
  channel,
  rank,
  isOwnChannel,
  onResultClick,
}: {
  channel: BrowseChannel;
  rank?: number;
  isOwnChannel: boolean;
  onResultClick?: () => void;
}) {
  const t = useTranslations('channels');
  const compact = useCompactNumber();
  const banner = getChannelImageUrl(channel.banner);
  const href = `/channels/${channel.handle}`;

  return (
    <div className="flex h-full flex-col overflow-hidden rounded-2xl border border-[var(--amanah-border)] bg-[var(--amanah-surface)] transition-shadow hover:shadow-md">
      <Link
        href={href}
        onClick={onResultClick}
        className="relative flex h-20 items-center justify-center overflow-hidden">
        {banner ? (
          <img src={banner} alt="" className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <ChannelBannerFallback name={channel.name} textClassName="text-base sm:text-base" />
        )}
        {rank !== undefined && (
          <span className="absolute left-3 top-3 rounded-full bg-white px-2 py-0.5 text-xs font-bold text-gray-900 shadow-sm rtl:left-auto rtl:right-3">
            #{rank}
          </span>
        )}
      </Link>
      <div className="flex flex-1 flex-col gap-3 px-4 pb-4">
        <ChannelAvatar
          name={channel.name}
          avatar={channel.avatar}
          className="relative z-10 -mt-6 h-12 w-12 border-2 border-[var(--amanah-surface)] text-sm"
        />
        <Link href={href} onClick={onResultClick} className="min-w-0">
          <p className="line-clamp-1 font-semibold text-[var(--amanah-text)]">{channel.name}</p>
          <p className="text-xs text-[var(--amanah-text-muted)]">
            {t('subscriberCount', { count: compact(channel.subscriberCount) })} ·{' '}
            {t('videoCount', { count: channel.videoCount })}
          </p>
        </Link>
        <div className="mt-auto flex items-center gap-2">
          {!isOwnChannel && (
            <ChannelSubscribeButton
              handle={channel.handle}
              isSubscribed={channel.isSubscribedByMe}
              className="min-w-0 flex-1"
            />
          )}
          <Link
            href={href}
            onClick={onResultClick}
            className={cn(
              'inline-flex h-8 items-center justify-center rounded-full border border-[var(--amanah-border)] px-4 text-xs font-semibold text-[var(--amanah-text)] transition-colors hover:bg-[var(--amanah-surface-raised)]',
              isOwnChannel && 'flex-1',
            )}>
            {t('visit')}
          </Link>
        </div>
      </div>
    </div>
  );
}
