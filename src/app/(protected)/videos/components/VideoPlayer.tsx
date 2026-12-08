'use client';

/* eslint-disable */

import { type ChangeEvent, type SyntheticEvent, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useRouter } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { AlertCircle, ArrowLeft, RotateCcw } from 'lucide-react';
import { useVideoAnalytics } from '@/hooks/useVideoAnalytics';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { type ContentSource, type ContentCategory } from '@/lib/analytics-events';
import { PlayIcon, PauseIcon, VolumeIcon, FullscreenIcon } from './icons/VideoIcons';
import { VideoAdGate } from '@/components/ads/VideoAdGate';
import { cn } from '@/lib/cn';
import { DEFAULT_PLAYBACK_LABEL, resolutionLabel, sortSourcesByQuality } from '@/lib/videoQuality';
import { useRuntimeVideoModesty } from '@/hooks/useRuntimeVideoModesty';
import { VideoBlurOverlay } from '@/components/videos/VideoBlurOverlay';

interface VideoSource {
  label: string;
  src: string;
}

interface VideoPlayerProps {
  videoId: number;
  sources: VideoSource[];
  onViewCounted?: () => void;
  thumbnail?: string;
  autoplay?: boolean;
  onGoBack?: () => void;
  // ── Analytics props ──
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
  contentCategory?: ContentCategory;
  isCreatorFollowed?: boolean;
  videoTitle?: string;
  creatorName?: string;
}

export function VideoPlayer({
  sources,
  thumbnail,
  autoplay = false,
  videoId,
  onViewCounted,
  userId,
  creatorId,
  contentSource,
  contentCategory,
  isCreatorFollowed = false,
  videoTitle,
  creatorName,
  onGoBack,
}: VideoPlayerProps) {
  return (
    <VideoAdGate contentKey={videoId} className="aspect-video h-auto w-full overflow-hidden rounded-lg bg-black">
      {({ contentReady }) => (
        <VideoPlayerInner
          sources={sources}
          thumbnail={thumbnail}
          autoplay={autoplay && contentReady}
          playbackEnabled={contentReady}
          videoId={videoId}
          onViewCounted={onViewCounted}
          userId={userId}
          creatorId={creatorId}
          contentSource={contentSource}
          contentCategory={contentCategory}
          isCreatorFollowed={isCreatorFollowed}
          videoTitle={videoTitle}
          creatorName={creatorName}
          onGoBack={onGoBack}
        />
      )}
    </VideoAdGate>
  );
}

/**
 * Player menus sit on the video, so they are always dark. Options get explicit colours and a dark
 * color-scheme, otherwise they inherit the controls' white text inside a light OS popup.
 */
const PLAYER_MENU_CLASS =
  'cursor-pointer rounded bg-black/70 px-2 py-1 text-sm text-white outline-none [color-scheme:dark] focus-visible:ring-2 focus-visible:ring-white/60 [&>option]:bg-neutral-900 [&>option]:text-white';

/** Starting quality: 720p when offered (sharp without the 1080p data cost), else the best available. */
function pickDefaultSource(sources: VideoSource[]): VideoSource | undefined {
  return sources.find((s) => s.label === DEFAULT_PLAYBACK_LABEL) ?? sources[0];
}

function VideoPlayerInner({
  sources: rawSources,
  thumbnail,
  autoplay = false,
  playbackEnabled = true,
  videoId,
  onViewCounted,
  userId,
  creatorId,
  contentSource,
  contentCategory,
  isCreatorFollowed = false,
  videoTitle,
  creatorName,
  onGoBack,
}: VideoPlayerProps & { playbackEnabled?: boolean }) {
  const router = useRouter();
  const t = useTranslations('videos');
  const tCommon = useTranslations('common');
  const videoRef = useRef<HTMLVideoElement>(null);
  useQualifiedViewTracking({ videoRef, contentId: videoId, videoId, userId, creatorId, contentSource });

  const [isPlaying, setIsPlaying] = useState(false);
  const [volume, setVolume] = useState(1);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [playbackRate, setPlaybackRate] = useState(1);
  const playbackRateRef = useRef(1);
  const [error, setError] = useState<string | null>(null);
  // Highest quality first, as quality menus list them.
  const sources = useMemo(() => sortSourcesByQuality(rawSources ?? []), [rawSources]);
  // Parents rebuild the sources array on every refetch; only a different set of files is a new video.
  const sourcesKey = sources.map((s) => `${s.label}=${s.src}`).join('|');
  const [currentSource, setCurrentSource] = useState<VideoSource>(
    pickDefaultSource(sources) ?? { label: 'Default', src: '' },
  );
  const [viewSent, setViewSent] = useState(false);
  // Real resolution of what is playing, shown when there is only one file to choose from.
  const [playingResolution, setPlayingResolution] = useState<string | null>(null);

  // Real-time runtime modesty blurring engine
  const {
    blurBoxes,
    enabled: modestyEnabled,
    toggleFilter: toggleModestyFilter,
    tier: modestyTier,
  } = useRuntimeVideoModesty(videoRef);

  useEffect(() => {
    if (sources.length > 0) {
      // Keep the viewer's chosen quality when it is still offered.
      setCurrentSource(
        (prev) => sources.find((s) => s.label === prev.label && s.src === prev.src) ?? pickDefaultSource(sources)!,
      );
    } else {
      setError('Failed to load video');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps -- keyed on content, not array identity
  }, [sourcesKey]);

  const historySentRef = useRef(false);
  const lastProgressSentRef = useRef(0);
  const seekFromRef = useRef<number>(0);

  // ── Analytics ────────────────────────────────────────────────────────────
  const {
    reset: analyticsReset,
    onVideoLeft: analyticsOnVideoLeft,
    onTimeUpdate: analyticsOnTimeUpdate,
    onVideoStart: analyticsOnVideoStart,
    onVideoPause: analyticsOnVideoPause,
    onSeekStart: analyticsOnSeekStart,
    onSkip: analyticsOnSkip,
  } = useVideoAnalytics({
    videoId: String(videoId),
    userId,
    creatorId,
    contentSource,
    contentCategory,
    isCreatorFollowed,
    videoTitle,
    creatorName,
  });

  // Reset analytics state when videoId changes
  useEffect(() => {
    analyticsReset();
  }, [videoId, analyticsReset]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    if (!playbackEnabled) {
      video.pause();
      setIsPlaying(false);
    } else if (autoplay) {
      video.play().catch(() => {});
    }
  }, [playbackEnabled, autoplay]);

  // Fire VideoSkipped / VideoAbandoned on unmount
  useEffect(() => {
    const video = videoRef.current;
    return () => {
      if (!video) return;
      analyticsOnVideoLeft(video.currentTime, video.duration);
    };
  }, [videoId, analyticsOnVideoLeft]);

  /* ------------------ BASIC CONTROLS ------------------ */

  const togglePlay = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    if (video.paused) {
      video.play();
    } else {
      video.pause();
    }
  }, []);

  const handleTimeUpdate = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    setProgress(video.currentTime);

    // Watch history and view tracking
    if (videoId) {
      const watchedSeconds = Math.floor(video.currentTime);
      const percent = video.duration ? watchedSeconds / video.duration : 0;

      // View count (10 seconds or 30%)
      if (!viewSent && (watchedSeconds >= 10 || percent >= 0.3)) {
        fetch(`/api/videos/${videoId}/view`, { method: 'POST' })
          .then((res) => res.json())
          .then((data) => {
            if (data.counted) onViewCounted?.();
          });
        setViewSent(true);
      }

      // Watch history — first hit (5 seconds, or half the duration for videos under 5 seconds)
      const firstHitThreshold =
        video.duration && video.duration < 5 ? Math.max(1, Math.floor(video.duration * 0.5)) : 5;
      if (!historySentRef.current && watchedSeconds >= firstHitThreshold) {
        historySentRef.current = true;
        fetch('/api/videos/history/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
        });
      }

      // Watch history — every 5s update
      if (watchedSeconds > 0 && watchedSeconds - lastProgressSentRef.current >= 5) {
        lastProgressSentRef.current = watchedSeconds;
        fetch('/api/videos/history/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
        });
      }
    }
  }, [videoId, viewSent, onViewCounted]);

  const handleSeek = useCallback((value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.currentTime = value;
  }, []);

  const handleVolume = useCallback((value: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.volume = value;
    video.muted = value === 0;
    setVolume(value);
  }, []);

  const handleFullscreen = useCallback(() => {
    videoRef.current?.requestFullscreen();
  }, []);

  const handlePlaybackRate = useCallback((rate: number) => {
    const video = videoRef.current;
    if (!video) return;
    video.playbackRate = rate;
    playbackRateRef.current = rate;
    setPlaybackRate(rate);
  }, []);

  /* ------------------ QUALITY SWITCH ------------------ */

  const handleQualityChange = useCallback((source: VideoSource) => {
    const video = videoRef.current;
    if (!video) return;

    const { currentTime } = video;
    const wasPlaying = !video.paused;

    setCurrentSource(source);
    video.src = source.src;
    video.load();

    const onLoaded = () => {
      video.currentTime = currentTime;
      // Loading a new src resets playbackRate to 1; keep the speed the viewer picked.
      video.playbackRate = playbackRateRef.current;
      if (wasPlaying) video.play().catch(() => {});
      video.removeEventListener('loadedmetadata', onLoaded);
    };

    video.addEventListener('loadedmetadata', onLoaded);
  }, []);

  /* ------------------ RESET ON VIDEO CHANGE ------------------ */

  useEffect(() => {
    historySentRef.current = false;
    lastProgressSentRef.current = 0;
    setViewSent(false);
  }, [videoId]);

  /* ------------------ UI ------------------ */

  const handleLoadedMetadata = useCallback((e: SyntheticEvent<HTMLVideoElement>) => {
    setDuration(e.currentTarget.duration);
    setPlayingResolution(resolutionLabel(e.currentTarget.videoWidth, e.currentTarget.videoHeight));
  }, []);

  const handleTimeUpdateEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      handleTimeUpdate();
      analyticsOnTimeUpdate(e.currentTarget.currentTime, e.currentTarget.duration);
    },
    [handleTimeUpdate, analyticsOnTimeUpdate],
  );

  const handlePlayEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      setIsPlaying(true);
      analyticsOnVideoStart(e.currentTarget.duration);
    },
    [analyticsOnVideoStart],
  );

  const handlePauseEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      setIsPlaying(false);
      analyticsOnVideoPause(e.currentTarget.currentTime, e.currentTarget.duration);
    },
    [analyticsOnVideoPause],
  );

  const handleEndedEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      setIsPlaying(false);
      analyticsOnVideoLeft(e.currentTarget.currentTime, e.currentTarget.duration);
      if (videoId) {
        fetch('/api/videos/history/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            videoId,
            progress: Math.floor(e.currentTarget.duration || e.currentTarget.currentTime),
            completed: true,
          }),
        });
      }
    },
    [videoId, analyticsOnVideoLeft],
  );

  const handleErrorEvent = useCallback(() => {
    setError('Failed to load video');
    setIsPlaying(false);
  }, []);

  const handleRetry = useCallback(() => {
    setError(null);
    setIsPlaying(false);
    const video = videoRef.current;
    if (!video) return;

    const targetSrc = currentSource?.src || sources[0]?.src;
    if (targetSrc) {
      video.src = targetSrc;
      video.load();
      if (autoplay || playbackEnabled) {
        video.play().catch(() => {});
      }
    } else {
      setError('Failed to load video');
    }
  }, [currentSource, sources, autoplay, playbackEnabled]);

  const handleGoBack = useCallback(() => {
    if (onGoBack) {
      onGoBack();
      return;
    }
    if (typeof window !== 'undefined' && window.history.length > 1) {
      router.back();
    } else {
      router.push('/videos');
    }
  }, [onGoBack, router]);

  const handleSeekingEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      seekFromRef.current = e.currentTarget.currentTime;
      analyticsOnSeekStart(e.currentTarget.currentTime);
    },
    [analyticsOnSeekStart],
  );

  const handleSeekedEvent = useCallback(
    (e: SyntheticEvent<HTMLVideoElement>) => {
      const from = seekFromRef.current;
      const to = e.currentTarget.currentTime;
      if (to - from > 3) {
        analyticsOnSkip(from, to, e.currentTarget.duration);
      }
    },
    [analyticsOnSkip],
  );

  const handleSeekInput = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      handleSeek(Number(e.target.value));
    },
    [handleSeek],
  );

  const handleVolumeInput = useCallback(
    (e: ChangeEvent<HTMLInputElement>) => {
      handleVolume(Number(e.target.value));
    },
    [handleVolume],
  );

  const handlePlaybackRateInput = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      handlePlaybackRate(Number(e.target.value));
    },
    [handlePlaybackRate],
  );

  const handleQualityInput = useCallback(
    (e: ChangeEvent<HTMLSelectElement>) => {
      const next = sources.find((s) => s.label === e.target.value);
      if (next && next.src !== currentSource.src) handleQualityChange(next);
    },
    [sources, currentSource.src, handleQualityChange],
  );

  return (
    <div className="group relative h-full w-full bg-black">
      {/* MODESTY FILTER BADGE */}
      {!error && (
        <button
          type="button"
          onClick={toggleModestyFilter}
          title={`Click to ${modestyEnabled ? 'disable' : 'enable'} modesty filter (${modestyTier} tier)`}
          className={cn(
            'absolute right-3 top-3 z-20 flex select-none items-center gap-1.5 rounded-full px-3 py-1 text-xs font-medium text-white shadow-md backdrop-blur-sm transition-opacity hover:opacity-95',
            modestyEnabled ? 'bg-emerald-600/90' : 'bg-neutral-700/80',
          )}>
          <span className="text-[13px]">{modestyEnabled ? '🛡️' : '⚪'}</span>
          <span>{modestyEnabled ? 'Modesty Filter Active' : 'Modesty Filter Off'}</span>
        </button>
      )}

      {/* CENTER PLAY BUTTON */}
      {!error && !isPlaying && playbackEnabled && (
        <button
          type="button"
          onClick={togglePlay}
          className="absolute inset-0 z-20 flex items-center justify-center bg-black/40">
          <PlayIcon className="h-16 w-16 text-white opacity-90" />
        </button>
      )}

      {/* VIDEO */}
      <video
        ref={videoRef}
        className={cn('h-full w-full cursor-pointer object-contain', error && 'pointer-events-none invisible')}
        poster={thumbnail}
        src={currentSource?.src || ''}
        autoPlay={autoplay && playbackEnabled}
        muted={volume === 0}
        playsInline
        onClick={togglePlay}
        onLoadedMetadata={handleLoadedMetadata}
        onTimeUpdate={handleTimeUpdateEvent}
        onPlay={handlePlayEvent}
        onPause={handlePauseEvent}
        onEnded={handleEndedEvent}
        onError={handleErrorEvent}
        onSeeking={handleSeekingEvent}
        onSeeked={handleSeekedEvent}>
        <track kind="captions" />
      </video>

      {/* RUNTIME MODESTY BLUR OVERLAY */}
      {!error && <VideoBlurOverlay videoRef={videoRef} blurBoxes={blurBoxes} enabled={modestyEnabled} />}

      {/* ERROR STATE */}
      {error && (
        <div className="absolute inset-0 z-30 flex select-none flex-col items-center justify-center bg-black/90 p-6 text-center backdrop-blur-md">
          <div className="mb-4 flex h-14 w-14 items-center justify-center rounded-full bg-red-500/10 text-red-500 ring-1 ring-red-500/20 sm:h-16 sm:w-16">
            <AlertCircle className="h-7 w-7 sm:h-8 sm:w-8" />
          </div>
          <h3 className="text-lg font-semibold tracking-tight text-white sm:text-xl">{t('videoFailedToLoad')}</h3>
          <p className="mt-2 max-w-md text-xs leading-relaxed text-slate-300 sm:text-sm">
            {t('videoFailedToLoadDesc')}
          </p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={handleRetry}
              className="inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-4 py-2 text-sm font-semibold text-white shadow-sm transition-all hover:bg-emerald-500 focus:outline-none focus:ring-2 focus:ring-emerald-500/50 active:scale-95">
              <RotateCcw className="h-4 w-4" />
              <span>{t('retry')}</span>
            </button>
            <button
              type="button"
              onClick={handleGoBack}
              className="inline-flex items-center gap-2 rounded-lg border border-white/20 bg-white/10 px-4 py-2 text-sm font-semibold text-white backdrop-blur-sm transition-all hover:bg-white/20 focus:outline-none focus:ring-2 focus:ring-white/30 active:scale-95">
              <ArrowLeft className="h-4 w-4" />
              <span>{tCommon('back')}</span>
            </button>
          </div>
        </div>
      )}

      {/* CONTROLS */}
      {!error && (
        <div className="absolute bottom-0 z-10 w-full bg-gradient-to-t from-black/80 to-transparent p-3 opacity-0 transition-opacity focus-within:opacity-100 group-hover:opacity-100">
          {/* SEEK */}
          <input
            type="range"
            min={0}
            max={duration}
            step={0.1}
            value={progress}
            onChange={handleSeekInput}
            className="mb-2 w-full"
          />

          <div className="flex items-center justify-between gap-4 text-white">
            {/* PLAY / PAUSE */}
            <button
              type="button"
              onClick={togglePlay}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md hover:bg-white/10">
              {isPlaying ? <PauseIcon className="h-6 w-6" /> : <PlayIcon className="h-6 w-6" />}
            </button>

            {/* VOLUME */}
            <div className="flex items-center gap-2">
              <VolumeIcon className="h-5 w-5" />
              <input
                type="range"
                min={0}
                max={1}
                step={0.05}
                value={volume}
                onChange={handleVolumeInput}
                className="w-20"
              />
            </div>

            {/* SPEED */}
            <select
              value={playbackRate}
              onChange={handlePlaybackRateInput}
              aria-label={t('playbackSpeed')}
              className={PLAYER_MENU_CLASS}>
              {[0.5, 1, 1.25, 1.5, 2].map((r) => (
                <option key={r} value={r}>
                  {r}x
                </option>
              ))}
            </select>

            {/* QUALITY: with a single file there is nothing to switch to, so show its real resolution, disabled */}
            {sources.length > 1 ? (
              <select
                value={currentSource.label}
                onChange={handleQualityInput}
                aria-label={t('videoQuality')}
                className={PLAYER_MENU_CLASS}>
                {sources.map((s) => (
                  <option key={s.label} value={s.label}>
                    {s.label}
                  </option>
                ))}
              </select>
            ) : (
              <select
                value="current"
                disabled
                aria-label={t('videoQuality')}
                title={t('onlyQualityAvailable')}
                className={cn(PLAYER_MENU_CLASS, 'cursor-default opacity-70')}>
                <option value="current">{playingResolution ?? '—'}</option>
              </select>
            )}

            {/* FULLSCREEN */}
            <button
              type="button"
              onClick={handleFullscreen}
              className="flex min-h-11 min-w-11 shrink-0 items-center justify-center rounded-md hover:bg-white/10">
              <FullscreenIcon className="h-6 w-6" />
            </button>
          </div>
        </div>
      )}
    </div>
  );
}
