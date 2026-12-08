'use client';

import { useSession } from 'next-auth/react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';

interface VideoInfoProps {
  channelName: string;
  channelAvatar?: string;
  subscribers?: number;
  isSubscribed?: boolean;
  isOwnChannel?: boolean;
  onSubscribe?: () => void;
}

export function VideoInfo({
  channelName,
  channelAvatar,
  subscribers = 0,
  isSubscribed = false,
  isOwnChannel = false,
  onSubscribe,
}: VideoInfoProps) {
  const t = useTranslations('videos');
  const { data: session } = useSession();
  const router = useRouter();

  const handleSubscribeClick = () => {
    if (!session) {
      router.push('/login');
      return;
    }
    onSubscribe?.();
  };

  const getInitials = (name: string) => {
    return name
      .split(' ')
      .map((n) => n[0])
      .join('')
      .toUpperCase()
      .slice(0, 2);
  };

  return (
    <div className="flex shrink-0 items-center gap-3">
      <div className="flex-shrink-0">
        <div className="h-10 w-10 overflow-hidden rounded-full bg-accent">
          {channelAvatar ? (
            <img src={channelAvatar} alt={channelName} className="h-full w-full object-cover" />
          ) : (
            <div className="flex h-full w-full items-center justify-center text-accent-foreground">
              {getInitials(channelName)}
            </div>
          )}
        </div>
      </div>

      <div className="min-w-0">
        <h4 className="truncate font-medium text-foreground">{channelName}</h4>
        <p className="truncate text-sm text-muted-foreground">{t('subscribers', { count: subscribers })}</p>
      </div>

      {!isOwnChannel && (
        <button
          onClick={handleSubscribeClick}
          className={`shrink-0 whitespace-nowrap rounded-full px-6 py-2 font-medium transition-colors ${
            isSubscribed
              ? 'bg-slate-100 text-foreground hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700'
              : 'bg-primary text-primary-foreground hover:bg-primary/90'
          }`}>
          {isSubscribed ? t('subscribed') : t('subscribe')}
        </button>
      )}
    </div>
  );
}
