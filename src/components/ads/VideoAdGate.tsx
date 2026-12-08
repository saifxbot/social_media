'use client';

import { useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useSession } from 'next-auth/react';
import { cn } from '@/lib/cn';
import { VideoPreRollAd } from '@/components/ads/VideoPreRollAd';
import { pickVideoAd, useVideoAds } from '@/features/ads/hooks/useVideoAds';

type GateRender = {
  contentReady: boolean;
  /** Pass to the player: called on play attempt, returns true if the gate is intercepting (ad pending). */
  onPlayIntercept: () => boolean;
  /** Pass to the player: bump signals "start playback now" (fires after the pre-roll finishes). */
  autoPlaySignal: number;
};

type Props = {
  /** Stable id for the content being watched (video id or post media id). */
  contentKey: string | number;
  className?: string;
  /** When false, skip ad fetching (e.g. own content). */
  enabled?: boolean;
  /**
   * When true, the pre-roll only starts once the child reports a user play
   * attempt via `onPlayIntercept` (click-to-play feed behavior). When false
   * (default), the pre-roll starts immediately once fetched — matching a
   * dedicated watch page where landing on the video begins playback.
   */
  requireUserPlay?: boolean;
  children: ReactNode | ((ctx: GateRender) => ReactNode);
};

/**
 * Gates content playback behind a YouTube-style skippable pre-roll when inventory exists.
 */
export function VideoAdGate({ contentKey, className, enabled = true, requireUserPlay = false, children }: Props) {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const { data: ads, isFetched } = useVideoAds(Boolean(enabled && userId));
  const ad = useMemo(() => pickVideoAd(ads, contentKey), [ads, contentKey]);

  const [dismissedForKey, setDismissedForKey] = useState<string | null>(null);
  const [started, setStarted] = useState(!requireUserPlay);
  const [autoPlaySignal, setAutoPlaySignal] = useState(0);
  const key = String(contentKey);
  const adFinished = dismissedForKey === key;

  useEffect(() => {
    // New content → allow a fresh pre-roll.
    setDismissedForKey((prev) => (prev === key ? prev : null));
    setStarted(!requireUserPlay);
  }, [key, requireUserPlay]);

  const hasPendingAd = enabled && Boolean(userId) && isFetched && Boolean(ad) && !adFinished;
  const shouldShowAd = hasPendingAd && started;

  const contentReady = !enabled || !userId || (isFetched && (!ad || adFinished));

  const handleAdComplete = useCallback(() => {
    setDismissedForKey(key);
    setAutoPlaySignal((n) => n + 1);
  }, [key]);

  const onPlayIntercept = () => {
    if (contentReady) return false;
    if (hasPendingAd && !started) setStarted(true);
    return true;
  };

  const isAspectConstrained = className?.includes('aspect-') && !className?.includes('h-');
  const heightClass = isAspectConstrained ? 'h-auto' : 'h-full';

  return (
    <div className={cn('relative w-full overflow-hidden', heightClass, className)}>
      {shouldShowAd && ad && userId && <VideoPreRollAd ad={ad} userId={userId} onComplete={handleAdComplete} />}
      <div className={cn('h-full w-full', shouldShowAd && 'pointer-events-none invisible')}>
        {typeof children === 'function' ? children({ contentReady, onPlayIntercept, autoPlaySignal }) : children}
      </div>
    </div>
  );
}
