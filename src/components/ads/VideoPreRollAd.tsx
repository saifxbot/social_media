'use client';

import { useEffect, useRef, useState } from 'react';
import { ExternalLink, Volume2, VolumeX, X } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';
import { trackEvent } from '@/lib/event-tracker';
import { AD_FORMAT, AD_MILESTONE, CONTENT_SOURCE, EVENTS, type AdMilestone } from '@/lib/analytics-events';
import type { FeedServedAd } from '@/features/ads/hooks/useFeedAds';

const SKIP_AFTER_SEC = 5;
/** Fallback duration when the creative is an image, not a video. */
const IMAGE_AD_DURATION_SEC = 8;

type Props = {
  ad: FeedServedAd;
  userId: string;
  className?: string;
  onComplete: () => void;
};

/**
 * YouTube-style pre-roll: plays (or shows) a sponsored creative before content,
 * with a skip button after SKIP_AFTER_SEC.
 */
export function VideoPreRollAd({ ad, userId, className, onComplete }: Props) {
  const tFeed = useTranslations('feed');
  const videoRef = useRef<HTMLVideoElement>(null);
  const completedRef = useRef(false);
  const impressionSentRef = useRef(false);
  const firedMilestonesRef = useRef<Set<AdMilestone>>(new Set());
  const [elapsed, setElapsed] = useState(0);
  const [muted, setMuted] = useState(true);
  const [impressionId, setImpressionId] = useState<number | null>(null);

  const isVideo = ad.creativeType === 'VIDEO_AD' && Boolean(ad.mediaUrl);
  const canSkip = elapsed >= SKIP_AFTER_SEC;

  const getDurationSec = () =>
    isVideo ? videoRef.current?.duration || 0 : IMAGE_AD_DURATION_SEC;

  const reportProgress = (watchedSec: number, durationSec: number) => {
    if (!durationSec) return;
    const pct = (watchedSec / durationSec) * 100;
    for (const milestone of [AD_MILESTONE.P25, AD_MILESTONE.P50, AD_MILESTONE.P75]) {
      if (pct >= milestone && !firedMilestonesRef.current.has(milestone)) {
        firedMilestonesRef.current.add(milestone);
        trackEvent({
          event_name: EVENTS.AD_PROGRESS_REACHED,
          user_id: userId,
          ad_id: ad.adId,
          properties: {
            milestone,
            ad_duration_sec: durationSec,
            watched_sec: watchedSec,
            exposure_number: 1,
            campaign_id: ad.campaignId,
            creative_id: ad.creativeId,
            placement: 'videos',
          },
        });
      }
    }
  };

  const finish = (reason: 'skip' | 'ended') => {
    if (completedRef.current) return;
    completedRef.current = true;
    const durationSec = getDurationSec();
    const watchedSec = isVideo ? videoRef.current?.currentTime || elapsed : elapsed;
    trackEvent({
      event_name: reason === 'skip' ? EVENTS.AD_SKIPPED : EVENTS.AD_COMPLETED,
      user_id: userId,
      ad_id: ad.adId,
      properties: {
        ad_duration_sec: durationSec,
        watched_sec: watchedSec,
        exposure_number: 1,
        campaign_id: ad.campaignId,
        creative_id: ad.creativeId,
        placement: 'videos',
      },
    });
    onComplete();
  };

  useEffect(() => {
    if (impressionSentRef.current) return;
    impressionSentRef.current = true;

    void (async () => {
      try {
        const res = await fetch('/api/ads/impressions', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            campaignId: ad.campaignId,
            creativeId: ad.creativeId,
            adId: ad.adId,
            placement: 'videos',
            pageUrl: typeof window !== 'undefined' ? window.location.pathname : '/videos',
            clickToken: ad.clickToken,
            clearingPrice: ad.clearingPrice,
          }),
        });
        if (res.ok) {
          const json = (await res.json()) as { id?: number };
          if (json.id) setImpressionId(json.id);
        }
      } catch {
        // non-blocking
      }

      trackEvent({
        event_name: EVENTS.AD_IMPRESSION,
        user_id: userId,
        ad_id: ad.adId,
        properties: {
          ad_format: AD_FORMAT.PREROLL,
          is_skippable: true,
          ad_duration_sec: isVideo ? 0 : IMAGE_AD_DURATION_SEC,
          watched_sec: 0,
          exposure_number: 1,
          content_source: CONTENT_SOURCE.VIDEOS_PAGE,
          campaign_id: ad.campaignId,
          creative_id: ad.creativeId,
          placement: 'videos',
        },
      });
    })();
  }, [ad, userId, isVideo]);

  // Elapsed timer + auto-complete for image ads
  useEffect(() => {
    const started = Date.now();
    const id = window.setInterval(() => {
      const sec = (Date.now() - started) / 1000;
      setElapsed(sec);
      if (!isVideo) {
        reportProgress(Math.min(sec, IMAGE_AD_DURATION_SEC), IMAGE_AD_DURATION_SEC);
        if (sec >= IMAGE_AD_DURATION_SEC) {
          finish('ended');
        }
      }
    }, 200);
    return () => window.clearInterval(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ad.adId, isVideo]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video || !isVideo) return;
    video.muted = muted;
    video.play().catch(() => {
      video.muted = true;
      setMuted(true);
      video.play().catch(() => {});
    });
  }, [isVideo, muted, ad.adId]);

  const handleCta = async () => {
    try {
      await fetch('/api/ads/clicks', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          impressionId: impressionId ?? undefined,
          campaignId: ad.campaignId,
          creativeId: ad.creativeId,
          adId: ad.adId,
          clickToken: ad.clickToken,
          clearingPrice: ad.clearingPrice,
        }),
      });
    } catch {
      // non-blocking
    }
    trackEvent({
      event_name: EVENTS.AD_CLICKED,
      user_id: userId,
      ad_id: ad.adId,
      properties: {
        ad_id: ad.adId,
        click_type: 'cta',
        campaign_id: ad.campaignId,
        creative_id: ad.creativeId,
        placement: 'videos',
      },
    });
    window.open(ad.ctaUrl, '_blank', 'noopener,noreferrer');
  };

  const skipLabel = canSkip ? 'Skip Ad' : `Skip in ${Math.ceil(SKIP_AFTER_SEC - elapsed)}`;

  return (
    <div
      className={cn(
        'absolute inset-0 z-30 flex flex-col overflow-hidden bg-black',
        className,
      )}>
      {isVideo ? (
        // eslint-disable-next-line jsx-a11y/media-has-caption
        <video
          ref={videoRef}
          className="h-full w-full object-contain"
          src={ad.mediaUrl!}
          playsInline
          muted={muted}
          onEnded={() => finish('ended')}
          onTimeUpdate={() => {
            if (!videoRef.current) return;
            setElapsed(videoRef.current.currentTime);
            reportProgress(videoRef.current.currentTime, videoRef.current.duration || 0);
          }}
        />
      ) : ad.mediaUrl ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={ad.mediaUrl} alt="" className="h-full w-full object-contain" />
      ) : (
        <div className="flex h-full w-full items-center justify-center bg-gradient-to-br from-slate-900 to-slate-800 p-8 text-center">
          <div>
            <p className="text-lg font-semibold text-white">{ad.headline}</p>
            {ad.description && <p className="mt-2 text-sm text-white/70">{ad.description}</p>}
          </div>
        </div>
      )}

      {/* Top bar */}
      <div className="pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between gap-3 bg-gradient-to-b from-black/70 to-transparent p-3">
        <div className="pointer-events-auto min-w-0">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-white/80">{tFeed('sponsored')}</p>
          <p className="truncate text-sm font-semibold text-white">
            {ad.advertiserName || ad.headline}
          </p>
        </div>
        <button
          type="button"
          onClick={() => setMuted((m) => !m)}
          className="pointer-events-auto rounded-full bg-black/50 p-2 text-white hover:bg-black/70"
          aria-label={muted ? 'Unmute ad' : 'Mute ad'}>
          {muted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
        </button>
      </div>

      {/* Bottom CTA + skip */}
      <div className="absolute inset-x-0 bottom-0 flex items-end justify-between gap-3 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 pt-12">
        <div className="min-w-0 flex-1">
          <p className="truncate text-sm font-semibold text-white">{ad.headline}</p>
          <button
            type="button"
            onClick={handleCta}
            className="mt-2 inline-flex items-center gap-1.5 rounded-lg bg-white px-3 py-1.5 text-xs font-bold text-black transition hover:bg-white/90">
            {ad.ctaText || 'Learn more'}
            <ExternalLink className="h-3.5 w-3.5" />
          </button>
        </div>
        <button
          type="button"
          disabled={!canSkip}
          onClick={() => finish('skip')}
          className={cn(
            'inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-semibold transition',
            canSkip
              ? 'bg-white/95 text-black hover:bg-white'
              : 'cursor-not-allowed bg-white/20 text-white/70',
          )}>
          {canSkip && <X className="h-4 w-4" />}
          {skipLabel}
        </button>
      </div>
    </div>
  );
}
