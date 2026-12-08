'use client';

import { useTranslations } from 'next-intl';

interface ChannelInfoProps {
  channelName: string;
  channelAvatar?: string;
  subscribers?: string;
  description?: string;
  isSubscribed?: boolean;
  onSubscribe?: () => void;
}

export function ChannelInfo({
  channelName,
  channelAvatar,
  subscribers = '0',
  description,
  isSubscribed = false,
  onSubscribe,
}: ChannelInfoProps) {
  const t = useTranslations('videos');
  return (
    <div className="flex gap-4 rounded-lg border border-border bg-card p-4">
      <div className="flex-shrink-0">
        <div className="h-12 w-12 overflow-hidden rounded-full bg-accent">
          {channelAvatar ? (
            <img src={channelAvatar} alt={channelName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-accent-foreground">
              {channelName.charAt(0).toUpperCase()}
            </div>
          )}
        </div>
      </div>

      <div className="min-w-0 flex-1">
        <h3 className="text-foreground">{channelName}</h3>
        <p className="text-muted-foreground">{t('subscribers', { count: subscribers })}</p>
        {description && <p className="mt-2 line-clamp-2 text-foreground">{description}</p>}
      </div>

      <div className="flex-shrink-0">
        <button
          onClick={onSubscribe}
          className={`rounded-full px-6 py-2 transition-colors ${
            isSubscribed
              ? 'bg-accent text-accent-foreground hover:bg-accent/80'
              : 'bg-primary text-primary-foreground hover:bg-primary/90'
          }`}>
          {isSubscribed ? t('subscribed') : t('subscribe')}
        </button>
      </div>
    </div>
  );
}
