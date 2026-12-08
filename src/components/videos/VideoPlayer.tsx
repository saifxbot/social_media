'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { AlertCircle, RotateCcw } from 'lucide-react';
import { cn } from '@/lib/cn';
import { useVideoAnalytics } from '@/hooks/useVideoAnalytics';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { DEFAULT_PLAYBACK_LABEL, sortSourcesByQuality } from '@/lib/videoQuality';
import { type ContentSource, type ContentCategory } from '@/lib/analytics-events';

interface VideoQuality {
  label: string;
  url: string;
}

export type VideoQualityControl = {
  qualities: VideoQuality[];
  current: string;
  select: (quality: VideoQuality) => void;
};

interface VideoPlayerProps {
  /**
   * When given, the quality picker is not drawn over the video. The player reports its quality
   * options here instead, so the page can show the picker next to its own action icons.
   */
  onQualityControlChange?: (control: VideoQualityControl | null) => void;
  src: string;
  /** Every rendition of the video; when more than one, the quality menu lists them all. */
  sources?: { label: string; src: string }[];
  qualifiedContentId?: string;
  className?: string;
  autoPlay?: boolean;
  controls?: boolean;
  muted?: boolean;
  loop?: boolean;
  playsInline?: boolean;
  poster?: string;
  onPlay?: () => void;
  onPause?: () => void;
  videoId?: number;
  userId?: string | null;
  creatorId?: string | null;
  contentSource?: ContentSource;
  contentCategory?: ContentCategory;
  isCreatorFollowed?: boolean;
  videoTitle?: string;
  creatorName?: string;
}

// Helper to detect network conditions
function getRecommendedQuality(): string {
  if (typeof navigator === 'undefined') return 'auto';

  const { connection } = navigator as Navigator & {
    connection?: {
      effectiveType?: string;
      downlink?: number;
      saveData?: boolean;
    };
  };

  if (connection) {
    // If data saver is on, use lowest quality
    if (connection.saveData) return '360p';

    // Based on effective connection type
    if (connection.effectiveType === '4g' && (connection.downlink || 10) > 5) {
      return DEFAULT_PLAYBACK_LABEL;
    }
    if (connection.effectiveType === '3g' || (connection.downlink || 10) < 2) {
      return '480p';
    }
  }

  return DEFAULT_PLAYBACK_LABEL; // Default to high quality
}

// Parse video URL to extract available qualities
function getVideoQualities(baseUrl: string): VideoQuality[] {
  const qualities: VideoQuality[] = [];

  // Check if the URL contains quality indicators
  if (baseUrl.includes('_720p')) {
    qualities.push({ label: '720p HD', url: baseUrl });
    // Also add 480p option by replacing the quality suffix
    const url480 = baseUrl.replace('_720p', '_480p');
    qualities.push({ label: '480p', url: url480 });
  } else if (baseUrl.includes('_480p')) {
    // If we only have 480p URL, try to get 720p
    const url720 = baseUrl.replace('_480p', '_720p');
    qualities.push({ label: '720p HD', url: url720 });
    qualities.push({ label: '480p', url: baseUrl });
  } else {
    // Standard video without quality variants
    qualities.push({ label: 'Default', url: baseUrl });
  }

  return qualities;
}

export function VideoPlayer({
  src,
  sources,
  className,
  autoPlay = false,
  controls = true,
  muted = false,
  loop = false,
  playsInline = true,
  poster,
  onPlay,
  onPause,
  videoId,
  qualifiedContentId,
  userId,
  creatorId,
  contentSource,
  contentCategory,
  isCreatorFollowed,
  videoTitle,
  creatorName,
  onQualityControlChange,
}: VideoPlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  useQualifiedViewTracking({
    videoRef,
    contentId: videoId ?? qualifiedContentId,
    videoId,
    userId,
    creatorId,
    contentSource,
  });
  const [qualities, setQualities] = useState<VideoQuality[]>([]);
  const [currentQuality, setCurrentQuality] = useState<string>('');
  const [currentSrc, setCurrentSrc] = useState(src);
  const [showQualityMenu, setShowQualityMenu] = useState(false);
  const [videoFailed, setVideoFailed] = useState(false);
  const qualityMenuRef = useRef<HTMLDivElement>(null);

  const historySentRef = useRef(false);
  const lastProgressSentRef = useRef(0);
  const viewSentRef = useRef(false);

  const analytics = useVideoAnalytics({
    videoId: String(videoId ?? 0),
    userId,
    creatorId,
    contentSource,
    contentCategory,
    isCreatorFollowed,
    videoTitle,
    creatorName,
  });

  // Reset tracking when videoId changes
  useEffect(() => {
    historySentRef.current = false;
    lastProgressSentRef.current = 0;
    viewSentRef.current = false;
  }, [videoId]);

  // Initialize qualities on mount
  useEffect(() => {
    setVideoFailed(false);
    const availableQualities =
      sources && sources.length > 1
        ? sortSourcesByQuality(sources).map((s) => ({ label: s.label, url: s.src }))
        : getVideoQualities(src);
    setQualities(availableQualities);

    // Auto-select quality based on network
    const recommended = getRecommendedQuality();
    const recommendedQuality =
      availableQualities.find((q) => q.label.toLowerCase().includes(recommended)) || availableQualities[0];

    if (recommendedQuality) {
      setCurrentQuality(recommendedQuality.label);
      setCurrentSrc(recommendedQuality.url);
    }
  }, [src, sources]);

  // Close quality menu when clicking outside
  useEffect(() => {
    function handleClickOutside(event: MouseEvent) {
      if (qualityMenuRef.current && !qualityMenuRef.current.contains(event.target as Node)) {
        setShowQualityMenu(false);
      }
    }
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const handleQualityChange = useCallback((quality: VideoQuality) => {
    const video = videoRef.current;
    if (!video) return;

    // Save current playback state
    const wasPlaying = !video.paused;
    const time = video.currentTime;

    setCurrentQuality(quality.label);
    setCurrentSrc(quality.url);
    setShowQualityMenu(false);

    // Wait for source change then restore state
    setTimeout(() => {
      if (videoRef.current) {
        videoRef.current.currentTime = time;
        if (wasPlaying) {
          videoRef.current.play().catch(() => {});
        }
      }
    }, 100);
  }, []);

  const handleTimeUpdate = useCallback(() => {
    if (!videoRef.current) return;
    const video = videoRef.current;

    analytics.onTimeUpdate(video.currentTime, video.duration);

    if (videoId) {
      const watchedSeconds = Math.floor(video.currentTime);
      const percent = video.duration ? watchedSeconds / video.duration : 0;

      // View count (10 seconds or 30%)
      if (!viewSentRef.current && (watchedSeconds >= 10 || percent >= 0.3)) {
        viewSentRef.current = true;
        fetch(`/api/videos/${videoId}/view`, { method: 'POST' })
          .then((res) => res.json())
          // eslint-disable-next-line no-console
          .catch((err) => console.error('Error reporting view:', err));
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
        })
          // eslint-disable-next-line no-console
          .catch((err) => console.error('Error reporting watch history:', err));
      }

      // Watch history — every 5s update
      if (watchedSeconds > 0 && watchedSeconds - lastProgressSentRef.current >= 5) {
        lastProgressSentRef.current = watchedSeconds;
        fetch('/api/videos/history/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
        })
          // eslint-disable-next-line no-console
          .catch((err) => console.error('Error reporting watch history update:', err));
      }
    }
  }, [analytics, videoId]);

  const handlePlay = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      analytics.onVideoStart(video.duration);
    }
    onPlay?.();
  }, [analytics, onPlay]);

  const handlePause = useCallback(() => {
    const video = videoRef.current;
    if (video) {
      analytics.onVideoPause(video.currentTime, video.duration);
    }
    onPause?.();
  }, [analytics, onPause]);

  const handleEnded = useCallback(() => {
    onPause?.();
    const video = videoRef.current;
    if (!video || !videoId) return;
    analytics.onVideoLeft(video.currentTime, video.duration);
    fetch('/api/videos/history/watch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        videoId,
        progress: Math.floor(video.duration || video.currentTime),
        completed: true,
      }),
    })
      // eslint-disable-next-line no-console
      .catch((err) => console.error('Error reporting watch history ended:', err));
  }, [analytics, onPause, videoId]);

  const handleSeeking = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    analytics.onSeekStart(video.currentTime);
  }, [analytics]);

  const handleSeeked = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    analytics.onSeekEnd(video.currentTime, video.duration);
  }, [analytics]);

  const handleVolumeChange = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;
    analytics.onVolumeChange(video.volume, video.currentTime, video.duration);
  }, [analytics]);

  useEffect(() => {
    function onFullscreenChange() {
      const video = videoRef.current;
      if (!video) return;
      const isFullscreen = document.fullscreenElement === video;
      analytics.onFullscreenChange(isFullscreen, video.currentTime, video.duration);
    }

    document.addEventListener('fullscreenchange', onFullscreenChange);
    return () => document.removeEventListener('fullscreenchange', onFullscreenChange);
  }, [analytics]);

  useEffect(() => {
    const mountedVideo = videoRef.current;
    return () => {
      if (!mountedVideo) return;
      analytics.onVideoLeft(mountedVideo.currentTime, mountedVideo.duration);
    };
  }, [analytics]);

  const handleQualityButtonClick = useCallback(() => {
    setShowQualityMenu((prev) => !prev);
  }, []);

  const handleAutoQualityClick = useCallback(() => {
    const recommended = getRecommendedQuality();
    const autoQuality = qualities.find((q) => q.label.toLowerCase().includes(recommended)) || qualities[0];
    if (autoQuality) handleQualityChange(autoQuality);
  }, [qualities, handleQualityChange]);

  const handleRetry = useCallback(() => {
    setVideoFailed(false);
    const v = videoRef.current;
    if (v) {
      v.load();
      if (autoPlay) v.play().catch(() => {});
    }
  }, [autoPlay]);

  const handleVideoError = useCallback(() => {
    setVideoFailed(true);
  }, []);

  // Only show quality selector if multiple qualities available
  const hasMultipleQualities = qualities.length > 1;

  useEffect(() => {
    if (!onQualityControlChange) return undefined;
    onQualityControlChange(
      qualities.length > 1 ? { qualities, current: currentQuality, select: handleQualityChange } : null,
    );
    return () => onQualityControlChange(null);
  }, [onQualityControlChange, qualities, currentQuality, handleQualityChange]);

  return (
    <div className="group relative h-full w-full">
      {videoFailed ? (
        <div
          className={cn(
            'flex min-h-48 w-full select-none flex-col items-center justify-center rounded-lg bg-slate-950 p-6 text-center text-white',
            className,
          )}>
          <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-red-500/10 text-red-500 ring-1 ring-red-500/20">
            <AlertCircle className="h-6 w-6" />
          </div>
          <p className="text-base font-semibold text-white">Video failed to load</p>
          <p className="mt-1 max-w-sm text-xs text-slate-300">
            We couldn&apos;t load this video. Please check your connection or try again.
          </p>
          <button
            type="button"
            onClick={handleRetry}
            className="mt-4 inline-flex items-center gap-2 rounded-lg bg-emerald-600 px-3.5 py-1.5 text-xs font-semibold text-white shadow-sm transition hover:bg-emerald-500 active:scale-95">
            <RotateCcw className="h-3.5 w-3.5" />
            <span>Retry</span>
          </button>
        </div>
      ) : (
        /* eslint-disable-next-line jsx-a11y/media-has-caption */
        <video
          ref={videoRef}
          src={currentSrc}
          className={cn('h-full w-full', className)}
          autoPlay={autoPlay}
          controls={controls}
          muted={muted}
          loop={loop}
          playsInline={playsInline}
          poster={poster}
          onError={handleVideoError}
          onTimeUpdate={handleTimeUpdate}
          onPlay={handlePlay}
          onPause={handlePause}
          onEnded={handleEnded}
          onSeeking={handleSeeking}
          onSeeked={handleSeeked}
          onVolumeChange={handleVolumeChange}
        />
      )}

      {/* Quality Selector Button */}
      {hasMultipleQualities && controls && !onQualityControlChange && (
        /* Sits in the small gap between the native volume and fullscreen icons; shown with the bar on hover. */
        <div
          ref={qualityMenuRef}
          className={cn(
            'absolute bottom-[38px] right-[84px] z-20 opacity-0 transition-opacity group-focus-within:opacity-100 group-hover:opacity-100',
            showQualityMenu && 'opacity-100',
          )}>
          {/* Quality Menu */}
          {showQualityMenu && (
            <div className="absolute bottom-full right-0 mb-2 min-w-[120px] overflow-hidden rounded-lg border border-white/20 bg-black/90 shadow-xl backdrop-blur-sm">
              <div className="border-b border-white/10 px-3 py-2 text-xs font-medium text-gray-400">Quality</div>
              {qualities.map((quality) => {
                // eslint-disable-next-line react-perf/jsx-no-new-function-as-prop
                const onSelect = () => handleQualityChange(quality);
                return (
                  <button
                    key={quality.label}
                    type="button"
                    onClick={onSelect}
                    className={cn(
                      'flex w-full items-center justify-between px-3 py-2 text-left text-sm text-white transition-colors hover:bg-white/20',
                      currentQuality === quality.label && 'bg-primary/30',
                    )}>
                    <span>{quality.label}</span>
                    {currentQuality === quality.label && (
                      <svg className="h-4 w-4 text-primary" fill="currentColor" viewBox="0 0 20 20">
                        <path
                          fillRule="evenodd"
                          d="M16.707 5.293a1 1 0 010 1.414l-8 8a1 1 0 01-1.414 0l-4-4a1 1 0 011.414-1.414L8 12.586l7.293-7.293a1 1 0 011.414 0z"
                          clipRule="evenodd"
                        />
                      </svg>
                    )}
                  </button>
                );
              })}
              <div className="border-t border-white/10 px-3 py-2">
                <button
                  type="button"
                  onClick={handleAutoQualityClick}
                  className="w-full text-left text-xs text-primary transition-colors hover:text-primary/80">
                  ✨ Auto ({getRecommendedQuality()})
                </button>
              </div>
            </div>
          )}

          {/* Quality Button */}
          <button
            type="button"
            onClick={handleQualityButtonClick}
            aria-label={`Quality: ${currentQuality || 'Auto'}`}
            title={`Quality: ${currentQuality || 'Auto'}`}
            className={cn(
              // Icon-only and the same size as the native control-bar icons (volume, fullscreen, menu).
              'flex h-6 w-6 items-center justify-center rounded-full text-white transition-colors',
              'bg-transparent hover:bg-white/20',
              showQualityMenu && 'bg-white/20',
            )}>
            <svg className="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path
                strokeLinecap="round"
                strokeLinejoin="round"
                strokeWidth={2}
                d="M10.325 4.317c.426-1.756 2.924-1.756 3.35 0a1.724 1.724 0 002.573 1.066c1.543-.94 3.31.826 2.37 2.37a1.724 1.724 0 001.065 2.572c1.756.426 1.756 2.924 0 3.35a1.724 1.724 0 00-1.066 2.573c.94 1.543-.826 3.31-2.37 2.37a1.724 1.724 0 00-2.572 1.065c-.426 1.756-2.924 1.756-3.35 0a1.724 1.724 0 00-2.573-1.066c-1.543.94-3.31-.826-2.37-2.37a1.724 1.724 0 00-1.065-2.572c-1.756-.426-1.756-2.924 0-3.35a1.724 1.724 0 001.066-2.573c-.94-1.543.826-3.31 2.37-2.37.996.608 2.296.07 2.572-1.065z"
              />
              <path strokeLinecap="round" strokeLinejoin="round" strokeWidth={2} d="M15 12a3 3 0 11-6 0 3 3 0 016 0z" />
            </svg>
          </button>
        </div>
      )}

      {/* Current Quality Badge */}
      {hasMultipleQualities && !controls && (
        <div className="absolute right-2 top-2 rounded bg-black/70 px-2 py-1 text-xs font-medium text-white">
          {currentQuality}
        </div>
      )}
    </div>
  );
}

// Simple inline video player without quality controls (for feeds)
export function VideoPlayerSimple({
  src,
  className,
  muted = true,
  loop = true,
  playsInline = true,
}: {
  src: string;
  className?: string;
  muted?: boolean;
  loop?: boolean;
  playsInline?: boolean;
}) {
  const [currentSrc, setCurrentSrc] = useState(src);

  useEffect(() => {
    // Auto-select quality based on network
    const qualities = getVideoQualities(src);
    const recommended = getRecommendedQuality();
    const recommendedQuality = qualities.find((q) => q.label.toLowerCase().includes(recommended)) || qualities[0];

    if (recommendedQuality) {
      setCurrentSrc(recommendedQuality.url);
    }
  }, [src]);

  return (
    // eslint-disable-next-line jsx-a11y/media-has-caption
    <video src={currentSrc} className={className} muted={muted} loop={loop} playsInline={playsInline} />
  );
}
