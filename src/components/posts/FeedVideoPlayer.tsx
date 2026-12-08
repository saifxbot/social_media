'use client';

import { cn } from '@/lib/cn';
import { Maximize2, Pause, Play, Volume2, VolumeX } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type PointerEvent, type KeyboardEvent } from 'react';
import { useTranslations } from 'next-intl';
import { useSession } from 'next-auth/react';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { useRuntimeVideoModesty } from '@/hooks/useRuntimeVideoModesty';
import { VideoBlurOverlay } from '@/components/videos/VideoBlurOverlay';
import { CONTENT_SOURCE, EVENTS, type ContentSource, type VideoPlayStartedProps } from '@/lib/analytics-events';
import { FeedPlayImpressionGate } from '@/lib/analytics/feed-play-impression-gate';
import { trackEvent } from '@/lib/event-tracker';

function getPreviewQualityUrl(url: string): string {
  if (url.includes('_720p')) {
    return url.replace('_720p', '_480p');
  }
  return url;
}

function formatTime(time: number): string {
  if (!Number.isFinite(time) || time < 0) return '0:00';
  const minutes = Math.floor(time / 60);
  const seconds = Math.floor(time % 60);
  return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
}

type FeedVideoPlayerProps = {
  src: string;
  videoId?: number;
  contentId?: number | string;
  contentSource?: ContentSource;
  creatorId?: string | null;
  poster?: string | null;
  durationHint?: number;
  className?: string;
  /** Opens immersive / modal view (Facebook “expand”). */
  onExpand?: () => void;
  /** When false, playback is blocked (e.g. pre-roll ad playing). */
  playbackEnabled?: boolean;
  /**
   * Called right before playback starts from a user gesture. Return `true` to
   * intercept (e.g. a pre-roll ad needs to play first) — the player will stay
   * paused and wait for `autoPlaySignal` to actually start.
   */
  onPlayIntercept?: () => boolean;
  /** Bump this value to programmatically start playback (e.g. after a pre-roll ad finishes). */
  autoPlaySignal?: number;
};

/**
 * YouTube/Facebook-style in-feed video: paused by default, plays only when the
 * user clicks the play icon, pauses when scrolled out of view.
 */
export function FeedVideoPlayer({
  src,
  videoId,
  contentId,
  contentSource = CONTENT_SOURCE.HOMEPAGE_FEED,
  creatorId,
  poster,
  durationHint,
  className,
  onExpand,
  playbackEnabled = true,
  onPlayIntercept,
  autoPlaySignal,
}: FeedVideoPlayerProps) {
  const t = useTranslations('posts');
  const { data: session } = useSession();
  const containerRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const playGateRef = useRef(new FeedPlayImpressionGate());
  const emitFeedPlay = useCallback(
    (exposureId: string) => {
      const id = contentId ?? videoId;
      if (contentSource !== CONTENT_SOURCE.HOMEPAGE_FEED || !session?.user?.id || id === undefined) return;
      const duration = videoRef.current?.duration ?? 0;
      trackEvent({
        event_name: EVENTS.VIDEO_PLAY_STARTED,
        user_id: session.user.id,
        content_id: String(id),
        creator_id: creatorId,
        properties: {
          exposure_id: exposureId,
          video_duration_sec: Number.isFinite(duration) && duration > 0 ? Math.max(1, Math.round(duration)) : 0,
          watched_sec: 0,
          watch_duration_sec: 0,
          watch_percent: 0,
          completion_percent: 0,
          content_source: contentSource,
          is_creator_followed: false,
        } satisfies VideoPlayStartedProps,
      });
    },
    [videoId, contentId, contentSource, creatorId, session?.user?.id],
  );
  const onContentExposed = useCallback(
    (exposureId: string) => {
      const ready = playGateRef.current.recordExposure(exposureId);
      if (ready) emitFeedPlay(ready);
    },
    [emitFeedPlay],
  );
  // Backup if server blur tooling is unavailable: runtime privacy overlay while playing.
  const { blurBoxes, enabled: modestyEnabled } = useRuntimeVideoModesty(videoRef);
  useQualifiedViewTracking({
    videoRef,
    contentId: contentId ?? videoId,
    videoId,
    userId: session?.user?.id,
    creatorId,
    contentSource,
    onContentExposed: contentSource === CONTENT_SOURCE.HOMEPAGE_FEED ? onContentExposed : undefined,
  });
  const hideControlsTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const userPausedRef = useRef(false);

  const historySentRef = useRef(false);
  const lastProgressSentRef = useRef(0);
  const viewSentRef = useRef(false);

  const [isInView, setIsInView] = useState(false);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(true);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(durationHint ?? 0);
  const [showControls, setShowControls] = useState(true);
  const [isScrubbing, setIsScrubbing] = useState(false);

  const previewUrl = getPreviewQualityUrl(src);

  useEffect(() => {
    playGateRef.current.reset();
    historySentRef.current = false;
    lastProgressSentRef.current = 0;
    viewSentRef.current = false;
    userPausedRef.current = false;
  }, [videoId, contentId, previewUrl, contentSource]);

  // Viewport-based muted autoplay (Facebook feed pattern)
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;

    const observer = new IntersectionObserver(
      ([entry]) => {
        setIsInView(entry.isIntersecting && entry.intersectionRatio >= 0.5);
      },
      { threshold: [0, 0.25, 0.5, 0.75, 1] },
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, []);

  // No autoplay: only pause when playback is disabled (pre-roll ad) or the
  // video is scrolled out of view. Starting playback always requires a click.
  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;

    if (!playbackEnabled) {
      video.pause();
      return;
    }

    if (!isInView) {
      video.pause();
    }
  }, [isInView, playbackEnabled]);

  // Programmatic "start now" signal, used after a pre-roll ad finishes.
  const isFirstAutoPlaySignal = useRef(true);
  useEffect(() => {
    if (isFirstAutoPlaySignal.current) {
      isFirstAutoPlaySignal.current = false;
      return;
    }
    if (autoPlaySignal === undefined) return;
    const video = videoRef.current;
    if (!video) return;
    userPausedRef.current = false;
    video.play().catch(() => {});
  }, [autoPlaySignal]);

  const scheduleHideControls = useCallback(() => {
    if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    hideControlsTimer.current = setTimeout(() => {
      if (!videoRef.current?.paused && !isScrubbing) {
        setShowControls(false);
      }
    }, 2500);
  }, [isScrubbing]);

  const revealControls = useCallback(() => {
    setShowControls(true);
    scheduleHideControls();
  }, [scheduleHideControls]);

  useEffect(() => {
    return () => {
      if (hideControlsTimer.current) clearTimeout(hideControlsTimer.current);
    };
  }, []);

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    if (video.paused) {
      if (onPlayIntercept?.()) {
        // A pre-roll ad (or other gate) will take over; wait for autoPlaySignal.
        return;
      }
      userPausedRef.current = false;
      video.play().catch(() => {});
    } else {
      userPausedRef.current = true;
      video.pause();
    }
    revealControls();
  }, [revealControls, onPlayIntercept]);

  const toggleMute = useCallback(
    (e?: { stopPropagation: () => void }) => {
      e?.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      const next = !video.muted;
      video.muted = next;
      setIsMuted(next);
      revealControls();
    },
    [revealControls],
  );

  const handleFullscreen = useCallback(
    (e: { stopPropagation: () => void }) => {
      e.stopPropagation();
      const video = videoRef.current;
      if (!video) return;
      if (document.fullscreenElement) {
        void document.exitFullscreen();
      } else {
        void (
          video.requestFullscreen?.() ??
          (video as HTMLVideoElement & { webkitEnterFullscreen?: () => void }).webkitEnterFullscreen?.()
        );
      }
      revealControls();
    },
    [revealControls],
  );

  const seekToClientX = useCallback((clientX: number, track: HTMLElement) => {
    const video = videoRef.current;
    if (!video || !video.duration) return;
    const rect = track.getBoundingClientRect();
    const ratio = Math.min(1, Math.max(0, (clientX - rect.left) / rect.width));
    video.currentTime = ratio * video.duration;
    setProgress(video.currentTime);
  }, []);

  const handleSeekPointerDown = (e: PointerEvent<HTMLDivElement>) => {
    e.stopPropagation();
    e.preventDefault();
    setIsScrubbing(true);
    setShowControls(true);
    seekToClientX(e.clientX, e.currentTarget);
    e.currentTarget.setPointerCapture(e.pointerId);
  };

  const handleSeekPointerMove = (e: PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    seekToClientX(e.clientX, e.currentTarget);
  };

  const handleSeekPointerUp = (e: PointerEvent<HTMLDivElement>) => {
    if (!isScrubbing) return;
    setIsScrubbing(false);
    seekToClientX(e.clientX, e.currentTarget);
    scheduleHideControls();
  };

  const reportWatchProgress = useCallback(() => {
    const video = videoRef.current;
    if (!video || !videoId) return;

    const watchedSeconds = Math.floor(video.currentTime);
    const percent = video.duration ? watchedSeconds / video.duration : 0;

    if (!viewSentRef.current && (watchedSeconds >= 10 || percent >= 0.3)) {
      viewSentRef.current = true;
      fetch(`/api/videos/${videoId}/view`, { method: 'POST' })
        .then((res) => res.json())
        .catch((err) => console.error('Error reporting view:', err));
    }

    const firstHitThreshold = video.duration && video.duration < 5 ? Math.max(1, Math.floor(video.duration * 0.5)) : 5;
    if (!historySentRef.current && watchedSeconds >= firstHitThreshold) {
      historySentRef.current = true;
      fetch('/api/videos/history/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
      }).catch((err) => console.error('Error reporting watch history:', err));
    }

    if (watchedSeconds > 0 && watchedSeconds - lastProgressSentRef.current >= 5) {
      lastProgressSentRef.current = watchedSeconds;
      fetch('/api/videos/history/watch', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
      }).catch((err) => console.error('Error reporting watch history update:', err));
    }
  }, [videoId]);

  const handleTimeUpdate = () => {
    const video = videoRef.current;
    if (!video || isScrubbing) return;
    setProgress(video.currentTime);
    reportWatchProgress();
  };

  const handleEnded = () => {
    setIsPlaying(false);
    setShowControls(true);
    const video = videoRef.current;
    if (!video || !videoId) return;
    fetch('/api/videos/history/watch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        videoId,
        progress: Math.floor(video.duration || video.currentTime),
        completed: true,
      }),
    }).catch((err) => console.error('Error reporting watch history ended:', err));
  };

  const handleKeyDown = (e: KeyboardEvent<HTMLDivElement>) => {
    if (e.key === ' ' || e.key === 'Enter') {
      e.preventDefault();
      togglePlay();
    } else if (e.key === 'm' || e.key === 'M') {
      toggleMute();
    } else if (e.key === 'f' || e.key === 'F') {
      handleFullscreen(e);
    }
  };

  const progressRatio = duration > 0 ? progress / duration : 0;

  return (
    <div
      ref={containerRef}
      role="group"
      tabIndex={0}
      aria-label={t('videoPlayer')}
      onKeyDown={handleKeyDown}
      onMouseEnter={revealControls}
      onMouseMove={revealControls}
      onMouseLeave={() => {
        if (isPlaying && !isScrubbing) setShowControls(false);
      }}
      className={cn(
        'group/video relative h-full w-full cursor-pointer overflow-hidden bg-black outline-none focus-visible:ring-2 focus-visible:ring-primary',
        className,
      )}>
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        className="h-full w-full object-cover"
        muted={isMuted}
        loop
        playsInline
        preload="metadata"
        poster={poster || undefined}
        src={previewUrl}
        onClick={togglePlay}
        onPlay={() => {
          setIsPlaying(true);
          scheduleHideControls();
          if (contentSource === CONTENT_SOURCE.HOMEPAGE_FEED) {
            const ready = playGateRef.current.recordPlay();
            if (ready) emitFeedPlay(ready);
          }
        }}
        onPause={() => {
          setIsPlaying(false);
          setShowControls(true);
        }}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={() => {
          if (videoRef.current?.duration) setDuration(videoRef.current.duration);
        }}
        onEnded={handleEnded}
      />

      <VideoBlurOverlay videoRef={videoRef} blurBoxes={blurBoxes} enabled={modestyEnabled && isPlaying} />

      {/* Center play affordance when paused */}
      {!isPlaying && (
        <button
          type="button"
          aria-label={t('play')}
          onClick={togglePlay}
          className="absolute inset-0 z-10 flex items-center justify-center">
          <span className="flex h-14 w-14 items-center justify-center rounded-full bg-black/55 shadow-lg backdrop-blur-sm transition hover:bg-black/70">
            <Play className="ml-0.5 h-7 w-7 fill-white text-white" />
          </span>
        </button>
      )}

      {/* Persistent unmute affordance (Facebook-style) */}
      {isMuted && (
        <button
          type="button"
          aria-label={t('turnOnSound')}
          onClick={toggleMute}
          className="absolute right-3 top-3 z-20 flex items-center gap-1.5 rounded-full bg-black/70 px-2.5 py-1.5 text-xs font-semibold text-white transition hover:bg-black/85">
          <VolumeX className="h-3.5 w-3.5" />
          <span>{t('tapForSound')}</span>
        </button>
      )}

      {/* Bottom control bar */}
      <div
        className={cn(
          'absolute inset-x-0 bottom-0 z-20 bg-gradient-to-t from-black/80 via-black/40 to-transparent px-3 pb-2.5 pt-10 transition-opacity duration-200',
          showControls || !isPlaying ? 'opacity-100' : 'pointer-events-none opacity-0',
        )}
        onClick={(e) => e.stopPropagation()}>
        {/* Scrubber */}
        <div
          role="slider"
          aria-label={t('seek')}
          aria-valuemin={0}
          aria-valuemax={Math.floor(duration)}
          aria-valuenow={Math.floor(progress)}
          tabIndex={0}
          className="group/scrub mb-2 flex h-4 cursor-pointer items-center"
          onPointerDown={handleSeekPointerDown}
          onPointerMove={handleSeekPointerMove}
          onPointerUp={handleSeekPointerUp}
          onPointerCancel={() => setIsScrubbing(false)}>
          <div className="relative h-1 w-full rounded-full bg-white/30 transition group-hover/scrub:h-1.5">
            <div
              className="absolute inset-y-0 left-0 rounded-full bg-white"
              style={{ width: `${progressRatio * 100}%` }}
            />
            <div
              className="absolute top-1/2 h-3 w-3 -translate-y-1/2 rounded-full bg-white opacity-0 shadow transition group-hover/scrub:opacity-100"
              style={{ left: `calc(${progressRatio * 100}% - 6px)` }}
            />
          </div>
        </div>

        <div className="flex items-center justify-between gap-2 text-white">
          <div className="flex items-center gap-2.5">
            <button
              type="button"
              aria-label={isPlaying ? t('pause') : t('play')}
              onClick={togglePlay}
              className="rounded p-0.5 hover:bg-white/10">
              {isPlaying ? <Pause className="h-5 w-5 fill-white" /> : <Play className="h-5 w-5 fill-white" />}
            </button>
            <button
              type="button"
              aria-label={isMuted ? t('unmute') : t('mute')}
              onClick={toggleMute}
              className="rounded p-0.5 hover:bg-white/10">
              {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>
            <span className="text-xs font-medium tabular-nums text-white/90">
              {formatTime(progress)}
              {duration > 0 ? ` / ${formatTime(duration)}` : ''}
            </span>
          </div>

          <div className="flex items-center gap-1">
            {onExpand && (
              <button
                type="button"
                aria-label={t('expandVideo')}
                onClick={(e) => {
                  e.stopPropagation();
                  onExpand();
                }}
                className="rounded px-2 py-1 text-xs font-semibold text-white/90 hover:bg-white/10">
                {t('expand')}
              </button>
            )}
            <button
              type="button"
              aria-label={t('fullscreen')}
              onClick={handleFullscreen}
              className="rounded p-1 hover:bg-white/10">
              <Maximize2 className="h-4 w-4" />
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
