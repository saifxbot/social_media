'use client';

import { useState } from 'react';
import { useTranslations } from 'next-intl';
import { Avatar, AvatarImage, AvatarFallback } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import { BadgeCheck } from 'lucide-react';
import { getChannelImageUrl } from '../utils';
import { ChannelBannerFallback } from '../ChannelBannerFallback';
import { AmanahImage } from '@/components/shared/amanah';
import { ChannelSubscribersDialog } from '../ChannelSubscribersDialog';

interface ChannelBannerProps {
  /** Needed to open the subscriber list for the owner. */
  channelId?: number;
  name: string;
  handle: string;
  avatar: string | null;
  banner: string | null;
  about: string | null;
  subscriberCount: number;
  videoCount: number;
  isSubscribed: boolean;
  isSubscribing: boolean;
  isOwner: boolean;
  onSubscribeToggle: () => void;
}

function formatCount(n: number): string {
  if (n >= 1_000_000) return `${(n / 1_000_000).toFixed(2)}M`;
  if (n >= 1_000) return `${(n / 1_000).toFixed(1)}K`;
  return n.toLocaleString();
}

const TRUNCATE_AT = 120;

export const ChannelBanner = ({
  channelId,
  name,
  handle,
  avatar,
  banner,
  about,
  subscriberCount,
  videoCount,
  isSubscribed,
  isSubscribing,
  isOwner,
  onSubscribeToggle,
}: ChannelBannerProps) => {
  const tCommon = useTranslations('common');
  const tVideos = useTranslations('videos');
  const avatarUrl = getChannelImageUrl(avatar);
  const bannerUrl = getChannelImageUrl(banner);
  const initials = name.charAt(0).toUpperCase();
  const [expanded, setExpanded] = useState(false);
  const [showSubscribers, setShowSubscribers] = useState(false);
  const canViewSubscribers = isOwner && !!channelId;

  const isTruncatable = !!about && about.length > TRUNCATE_AT;
  const displayedAbout = about ? (expanded || !isTruncatable ? about : about.slice(0, TRUNCATE_AT).trimEnd()) : null;

  return (
    <div>
      {/* Banner image */}
      {bannerUrl ? (
        <AmanahImage
          src={bannerUrl}
          variant="cover"
          className="h-[180px] w-full rounded-2xl object-cover"
          alt={`${name} banner`}
        />
      ) : (
        <ChannelBannerFallback name={name} className="h-[180px] rounded-2xl" textClassName="text-3xl" />
      )}

      {/* Channel info row */}
      <div className="mt-5 flex items-start gap-5">
        {/* Avatar */}
        <Avatar className="h-20 w-20 shrink-0 text-2xl">
          {avatarUrl && <AvatarImage src={avatarUrl} alt={name} />}
          <AvatarFallback className="text-2xl">{initials}</AvatarFallback>
        </Avatar>

        {/* Text info */}
        <div className="min-w-0 flex-1">
          {/* Channel name */}
          <h1 className="flex items-center gap-1.5 text-2xl font-bold leading-tight text-foreground">
            {name}
            <BadgeCheck className="h-5 w-5 shrink-0 text-primary" />
          </h1>

          {/* Handle · subscribers · video count */}
          <p className="mt-1 text-sm text-muted-foreground">
            @{handle}
            {' · '}
            {canViewSubscribers ? (
              <button
                type="button"
                onClick={() => setShowSubscribers(true)}
                className="rounded hover:text-foreground hover:underline focus:outline-none focus-visible:ring-2 focus-visible:ring-primary"
                aria-label="View subscribers">
                {tVideos('subscribers', { count: formatCount(subscriberCount) })}
              </button>
            ) : (
              tVideos('subscribers', { count: formatCount(subscriberCount) })
            )}
            {' · '}
            {tVideos('videoCount', { count: videoCount })}
          </p>

          {/* Description with expand/collapse */}
          {displayedAbout && (
            <p className="mt-2 min-w-0 break-words break-all text-sm text-muted-foreground [overflow-wrap:anywhere]">
              {displayedAbout}
              {isTruncatable && !expanded && (
                <>
                  {' '}
                  <button onClick={() => setExpanded(true)} className="font-semibold text-foreground hover:underline">
                    {tVideos('showMore')}
                  </button>
                </>
              )}
              {expanded && (
                <>
                  {' '}
                  <button onClick={() => setExpanded(false)} className="font-semibold text-foreground hover:underline">
                    {tVideos('showLess')}
                  </button>
                </>
              )}
            </p>
          )}

          {/* Subscribe button */}
          {!isOwner && (
            <div className="mt-4">
              <Button
                onClick={onSubscribeToggle}
                disabled={isSubscribing}
                variant={isSubscribed ? 'outline' : 'default'}
                className={
                  isSubscribed
                    ? 'rounded-full'
                    : 'rounded-full bg-foreground text-background hover:bg-foreground/90 dark:bg-foreground dark:text-background'
                }>
                {isSubscribing ? tCommon('loading') : isSubscribed ? tVideos('subscribed') : tVideos('subscribe')}
              </Button>
            </div>
          )}
        </div>
      </div>
      {canViewSubscribers && (
        <ChannelSubscribersDialog channelId={channelId} open={showSubscribers} onOpenChange={setShowSubscribers} />
      )}
    </div>
  );
};
