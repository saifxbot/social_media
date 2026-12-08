'use client';

import Link from 'next/link';
import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { ChannelBannerFallback } from './ChannelBannerFallback';
import { getChannelImageUrl } from './utils';
import { trackConfirmedAction } from '@/lib/event-tracker';

interface ChannelCardProps {
  name: string;
  handle: string;
  avatar: string | null;
  banner: string | null;
  about: string | null;
  subscriberCount: number;
  isSubscribedByMe?: boolean;
}

export const ChannelCard = ({
  name,
  handle,
  avatar,
  banner,
  about,
  subscriberCount,
  isSubscribedByMe = false,
}: ChannelCardProps) => {
  const avatarUrl = getChannelImageUrl(avatar);
  const bannerUrl = getChannelImageUrl(banner);
  const [isSubscribed, setIsSubscribed] = useState(isSubscribedByMe);
  const [isSubscribing, setIsSubscribing] = useState(false);

  const handleSubscribe = async (e: React.MouseEvent) => {
    e.preventDefault();
    e.stopPropagation();
    if (isSubscribing || isSubscribed) return;
    setIsSubscribing(true);
    try {
      const res = await fetch(`/api/channels/${handle}/subscribe`, { method: 'POST' });
      if (res.ok) {
        setIsSubscribed(true);
        trackConfirmedAction('subscribe');
      }
    } finally {
      setIsSubscribing(false);
    }
  };

  return (
    <Link href={`/channels/${handle}`} className="w-full max-w-sm">
      <div className="relative h-80 overflow-hidden rounded-3xl bg-cover bg-center">
        {/* Banner/Avatar as full background */}
        {bannerUrl || avatarUrl ? (
          <img src={bannerUrl || avatarUrl} alt={name} className="absolute inset-0 h-full w-full object-cover" />
        ) : (
          <ChannelBannerFallback name={name} className="absolute inset-0" textClassName="text-3xl" />
        )}

        {/* Top-left subscribe icon — hidden when already subscribed */}
        {!isSubscribed && (
          <button
            onClick={handleSubscribe}
            disabled={isSubscribing}
            aria-label="Subscribe to channel"
            className="absolute left-4 top-4 flex h-10 w-10 items-center justify-center rounded-full border border-white/30 bg-white/20 text-white backdrop-blur transition-colors hover:bg-white/30 disabled:opacity-50">
            <UserPlus className="h-5 w-5" />
          </button>
        )}

        {/* Bottom gradient overlay */}
        <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-6 pb-6 pt-12">
          <h2 className="text-xl font-bold leading-tight text-white">{name}</h2>
          <p className="mb-1 text-sm text-gray-300">@{handle}</p>
          {about && <p className="line-clamp-2 text-xs text-gray-300">{about}</p>}
        </div>
      </div>
    </Link>
  );
};
