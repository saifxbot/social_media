'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Maximize, Pause, Play, SkipForward, Volume2, VolumeX } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahImageFallback, useAmanahPoster } from './AmanahImage';

export interface AmanahHeroVideoProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  src: string;
  title?: React.ReactNode;
  poster?: string;
  /** Accessible description for the video. */
  ariaLabel?: string;
  autoPlay?: boolean;
  loop?: boolean;
  muted?: boolean;
  playsInline?: boolean;
  /** Optional action shown beside play, matching the Figma next-video control. */
  onNext?: () => void;
  onEnded?: () => void;
}

function formatTime(value: number) {
  if (!Number.isFinite(value) || value < 0) return '0:00';

  const totalSeconds = Math.floor(value);
  const hours = Math.floor(totalSeconds / 3600);
  const minutes = Math.floor((totalSeconds % 3600) / 60);
  const seconds = totalSeconds % 60;

  if (hours > 0) {
    return `${hours}:${String(minutes).padStart(2, '0')}:${String(seconds).padStart(2, '0')}`;
  }

  return `${minutes}:${String(seconds).padStart(2, '0')}`;
}

/**
 * Figma: Videos hero player (`239:6563`, first content section).
 *
 * A reusable, fully interactive version of the wide featured video in the
 * design. Native media remains the playback source while the controls follow
 * Amanah's shared tokens and the compact Figma layout.
 */
export function AmanahHeroVideo({
  src,
  title,
  poster,
  ariaLabel = 'Featured video',
  autoPlay = false,
  loop = false,
  muted = false,
  playsInline = true,
  onNext,
  onEnded,
  className,
  ...props
}: AmanahHeroVideoProps) {
  const rootRef = useRef<HTMLElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [isMuted, setIsMuted] = useState(muted);
  const [currentTime, setCurrentTime] = useState(0);
  const [duration, setDuration] = useState(0);
  const [buffered, setBuffered] = useState(0);
  const [hasError, setHasError] = useState(false);
  const safePoster = useAmanahPoster(poster);

  useEffect(() => {
    setHasError(false);
    setCurrentTime(0);
    setDuration(0);
    setBuffered(0);
    setIsPlaying(false);
  }, [src]);

  useEffect(() => {
    const video = videoRef.current;
    if (!video) return;
    video.muted = muted;
    setIsMuted(muted);
  }, [muted]);

  const togglePlayback = useCallback(() => {
    const video = videoRef.current;
    if (!video || hasError) return;

    if (video.paused) {
      video.play().catch(() => setHasError(true));
    } else {
      video.pause();
    }
  }, [hasError]);

  const toggleMute = useCallback(() => {
    const video = videoRef.current;
    if (!video) return;

    video.muted = !video.muted;
    setIsMuted(video.muted);
  }, []);

  const enterFullscreen = useCallback(() => {
    const root = rootRef.current;
    if (!root) return;
    root.requestFullscreen?.().catch(() => undefined);
  }, []);

  const handleSeek = useCallback((event: React.ChangeEvent<HTMLInputElement>) => {
    const video = videoRef.current;
    if (!video) return;

    const nextTime = Number(event.target.value);
    video.currentTime = nextTime;
    setCurrentTime(nextTime);
  }, []);

  const updateBuffered = useCallback(() => {
    const video = videoRef.current;
    if (!video || video.buffered.length === 0 || !video.duration) return;
    setBuffered((video.buffered.end(video.buffered.length - 1) / video.duration) * 100);
  }, []);

  const handleEnded = useCallback(() => {
    setIsPlaying(false);
    onEnded?.();
  }, [onEnded]);

  const handleLoadedMetadata = useCallback((event: React.SyntheticEvent<HTMLVideoElement>) => {
    setDuration(event.currentTarget.duration || 0);
  }, []);

  const handleDurationChange = useCallback((event: React.SyntheticEvent<HTMLVideoElement>) => {
    setDuration(event.currentTarget.duration || 0);
  }, []);

  const handleTimeUpdate = useCallback((event: React.SyntheticEvent<HTMLVideoElement>) => {
    setCurrentTime(event.currentTarget.currentTime);
  }, []);

  const handlePlay = useCallback(() => setIsPlaying(true), []);
  const handlePause = useCallback(() => setIsPlaying(false), []);
  const handleError = useCallback(() => setHasError(true), []);

  const progress = duration > 0 ? (currentTime / duration) * 100 : 0;
  const timeLabel = useMemo(() => `${formatTime(currentTime)} / ${formatTime(duration)}`, [currentTime, duration]);
  const bufferedStyle = useMemo(() => ({ width: `${buffered}%` }), [buffered]);
  const progressStyle = useMemo(() => ({ width: `${progress}%` }), [progress]);

  return (
    <section
      {...props}
      ref={rootRef}
      aria-label={ariaLabel}
      className={cn(
        'group relative aspect-[1049/316] min-h-[178px] w-full overflow-hidden rounded-[var(--amanah-radius-media)]',
        'bg-[var(--amanah-media-placeholder)] text-[var(--amanah-on-media)] shadow-[var(--amanah-shadow-1)]',
        className,
      )}>
      <AmanahImageFallback variant="video" alt={ariaLabel} className="absolute inset-0" />
      {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
      <video
        ref={videoRef}
        src={src}
        poster={safePoster}
        autoPlay={autoPlay}
        loop={loop}
        muted={muted}
        playsInline={playsInline}
        preload="metadata"
        aria-label={ariaLabel}
        className="absolute inset-0 h-full w-full cursor-pointer object-cover"
        onClick={togglePlayback}
        onLoadedMetadata={handleLoadedMetadata}
        onDurationChange={handleDurationChange}
        onTimeUpdate={handleTimeUpdate}
        onProgress={updateBuffered}
        onPlay={handlePlay}
        onPause={handlePause}
        onEnded={handleEnded}
        onError={handleError}
      />

      <div
        aria-hidden
        className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/5 to-black/10"
      />

      {title && (
        <h2 className="pointer-events-none absolute bottom-14 start-6 z-10 max-w-[22rem] text-base font-medium leading-5 text-white drop-shadow-sm sm:text-lg sm:leading-6">
          {title}
        </h2>
      )}

      {!isPlaying && !hasError && (
        <button
          type="button"
          onClick={togglePlayback}
          aria-label="Play video"
          className="absolute left-1/2 top-1/2 z-20 flex h-14 w-14 -translate-x-1/2 -translate-y-1/2 items-center justify-center rounded-full bg-black/45 text-white backdrop-blur-[2px] transition-transform hover:scale-105 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white">
          <Play className="ms-1 h-8 w-8 fill-current" />
        </button>
      )}

      {hasError && (
        <div className="absolute inset-0 z-30 flex items-center justify-center bg-black/70 px-6 text-center text-sm font-medium text-white">
          This video is unavailable.
        </div>
      )}

      <div className="absolute inset-x-0 bottom-0 z-20 px-4 pb-3 text-white sm:px-6">
        <div className="relative mb-2 h-[3px] w-full bg-white/30">
          <span className="absolute inset-y-0 start-0 bg-white/45" style={bufferedStyle} />
          <span className="absolute inset-y-0 start-0 bg-[var(--amanah-primary)]" style={progressStyle} />
          <input
            type="range"
            min={0}
            max={duration || 0}
            step={0.1}
            value={Math.min(currentTime, duration || 0)}
            onChange={handleSeek}
            aria-label="Video progress"
            className="absolute -inset-y-2 left-0 h-[19px] w-full cursor-pointer opacity-0"
          />
        </div>

        <div className="flex h-5 items-center gap-4">
          <button type="button" onClick={togglePlayback} aria-label={isPlaying ? 'Pause video' : 'Play video'}>
            {isPlaying ? <Pause className="h-4 w-4 fill-current" /> : <Play className="h-4 w-4 fill-current" />}
          </button>
          {onNext && (
            <button type="button" onClick={onNext} aria-label="Next video">
              <SkipForward className="h-4 w-4 fill-current" />
            </button>
          )}
          <button type="button" onClick={toggleMute} aria-label={isMuted ? 'Unmute video' : 'Mute video'}>
            {isMuted ? <VolumeX className="h-4 w-4" /> : <Volume2 className="h-4 w-4" />}
          </button>
          <span className="text-[10px] tabular-nums leading-3">{timeLabel}</span>
          <button type="button" onClick={enterFullscreen} aria-label="Enter fullscreen" className="ms-auto">
            <Maximize className="h-4 w-4" />
          </button>
        </div>
      </div>
    </section>
  );
}
