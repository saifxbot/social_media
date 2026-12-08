'use client';

import { useEffect, useRef, useState } from 'react';
import { Users, Clock, Radio, WifiOff } from 'lucide-react';

interface LivePlayerProps {
  playbackUrl: string;
  webrtcPlaybackUrl?: string;
  title: string;
  channelName?: string;
  channelAvatar?: string;
  viewerCount?: number;
  startedAt?: string;
  onStreamEnd?: () => void;
}

export function LivePlayer({
  playbackUrl,
  webrtcPlaybackUrl,
  title,
  channelName,
  channelAvatar,
  viewerCount = 0,
  startedAt,
  onStreamEnd,
}: LivePlayerProps) {
  const videoRef = useRef<HTMLVideoElement>(null);
  const hlsRef = useRef<any>(null);
  const [isPlaying, setIsPlaying] = useState(false);
  const [hasError, setHasError] = useState(false);
  const [errorDetails, setErrorDetails] = useState('');
  const [isBuffering, setIsBuffering] = useState(true);
  const [duration, setDuration] = useState(0);

  // Duration timer
  useEffect(() => {
    if (!startedAt || hasError) return;
    const start = new Date(startedAt).getTime();

    const interval = setInterval(() => {
      setDuration(Math.floor((Date.now() - start) / 1000));
    }, 1000);

    return () => clearInterval(interval);
  }, [startedAt, hasError]);

  // Initialize LL-HLS playback
  useEffect(() => {
    const video = videoRef.current;
    if (!video || !playbackUrl) return;

    let nativeErrorListener: ((e: Event) => void) | null = null;
    let nativeLoadedMetadataListener: (() => void) | null = null;

    const initPlayer = async () => {
      try {
        const Hls = (await import('hls.js')).default;

        // 1. Prefer HLS.js for maximum compatibility across browsers
        if (Hls.isSupported()) {
          console.log('Initializing HLS.js playback for:', playbackUrl);
          const hls = new Hls({
            lowLatencyMode: true,
            enableWorker: true,
            // Built-in retry behaviors
            manifestLoadingMaxRetry: 10,
            manifestLoadingRetryDelay: 2000,
            manifestLoadingMaxRetryDelay: 4000,
            levelLoadingMaxRetry: 10,
            levelLoadingRetryDelay: 2000,
            fragLoadingMaxRetry: 10,
            fragLoadingRetryDelay: 2000,
          });

          hlsRef.current = hls;
          hls.loadSource(playbackUrl);
          hls.attachMedia(video);

          hls.on(Hls.Events.MANIFEST_PARSED, () => {
            console.log('HLS manifest parsed, starting playback');
            video.play().catch((err) => {
              console.warn('HLS.js autoplay failed:', err);
              setIsPlaying(false);
            });
            setIsBuffering(false);
          });

          hls.on(Hls.Events.ERROR, (_: any, data: any) => {
            console.error('HLS.js error event:', data);
            if (data.fatal) {
              switch (data.type) {
                case Hls.ErrorTypes.NETWORK_ERROR:
                  console.error('Fatal LL-HLS network error:', data);
                  if (data.details === Hls.ErrorDetails.MANIFEST_LOAD_ERROR) {
                    console.error('Manifest load failed after retries. Stream is offline.');
                    setErrorDetails(`HLS Manifest Load Error: ${data.details} (Stream offline/404)`);
                    setHasError(true);
                    onStreamEnd?.();
                  } else {
                    console.log('Attempting network error recovery...');
                    hls.startLoad();
                  }
                  break;
                case Hls.ErrorTypes.MEDIA_ERROR:
                  console.warn('Fatal media error, attempting recovery...', data);
                  hls.recoverMediaError();
                  break;
                default:
                  console.error('Fatal HLS error, cannot recover:', data);
                  setErrorDetails(`Fatal HLS Error: ${data.type} (${data.details})`);
                  setHasError(true);
                  onStreamEnd?.();
                  break;
              }
            } else {
              console.warn('Non-fatal HLS.js error:', data);
            }
          });
          return;
        }
      } catch (err: any) {
        console.error('Failed to load HLS.js:', err);
      }

      // 2. Fall back to native HLS if HLS.js is not supported (e.g. iOS Safari)
      if (video.canPlayType('application/vnd.apple.mpegurl')) {
        console.log('Using native HLS playback (Safari/iOS detected)');
        video.src = playbackUrl;

        nativeErrorListener = () => {
          console.error('Native HTML5 video error occurred:', video.error);
          setErrorDetails(
            `Native Video Error: Code ${video.error?.code || 'unknown'} - ${video.error?.message || 'unknown'}`,
          );
          setHasError(true);
        };
        video.addEventListener('error', nativeErrorListener);

        nativeLoadedMetadataListener = () => {
          video.play().catch((err) => {
            console.warn('Native autoplay failed:', err);
            setIsPlaying(false);
          });
        };
        video.addEventListener('loadedmetadata', nativeLoadedMetadataListener);
        return;
      }

      // Neither is supported
      console.error('HLS playback is not supported in this browser.');
      setErrorDetails('HLS playback is not supported in this browser.');
      setHasError(true);
    };

    initPlayer();

    // Video event listeners
    const handlePlaying = () => {
      setIsPlaying(true);
      setIsBuffering(false);
    };
    const handleWaiting = () => setIsBuffering(true);

    video.addEventListener('playing', handlePlaying);
    video.addEventListener('waiting', handleWaiting);

    return () => {
      video.removeEventListener('playing', handlePlaying);
      video.removeEventListener('waiting', handleWaiting);
      if (nativeErrorListener) {
        video.removeEventListener('error', nativeErrorListener);
      }
      if (nativeLoadedMetadataListener) {
        video.removeEventListener('loadedmetadata', nativeLoadedMetadataListener);
      }
      if (hlsRef.current) {
        console.log('Destroying HLS.js instance');
        hlsRef.current.destroy();
        hlsRef.current = null;
      }
    };
  }, [playbackUrl]);

  const formatDuration = (seconds: number) => {
    const h = Math.floor(seconds / 3600);
    const m = Math.floor((seconds % 3600) / 60);
    const s = seconds % 60;
    if (h > 0) return `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}`;
    return `${m}:${String(s).padStart(2, '0')}`;
  };

  return (
    <div className="relative w-full overflow-hidden rounded-2xl bg-black">
      {/* Video element */}
      <div className="relative aspect-video w-full">
        <video ref={videoRef} autoPlay playsInline controls className="h-full w-full object-contain" />

        {/* Live badge overlay */}
        <div className="absolute left-4 top-4 flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-lg bg-red-600 px-3 py-1.5 text-xs font-bold text-white shadow-lg">
            <span className="h-2 w-2 animate-pulse rounded-full bg-white" />
            LIVE
          </span>
          {startedAt && (
            <span className="flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
              <Clock className="h-3.5 w-3.5" />
              {formatDuration(duration)}
            </span>
          )}
          <span className="flex items-center gap-1.5 rounded-lg bg-black/60 px-3 py-1.5 text-xs font-medium text-white backdrop-blur-sm">
            <Users className="h-3.5 w-3.5" />
            {viewerCount} watching
          </span>
        </div>

        {/* Buffering overlay */}
        {isBuffering && !hasError && (
          <div className="absolute inset-0 flex items-center justify-center bg-black/30">
            <div className="h-12 w-12 animate-spin rounded-full border-4 border-white border-t-transparent" />
          </div>
        )}

        {/* Error/Ended overlay */}
        {hasError && (
          <div className="absolute inset-0 flex flex-col items-center justify-center bg-black/80 p-4 text-center">
            <WifiOff className="mb-3 h-12 w-12 text-white/60" />
            <p className="text-lg font-semibold text-white">Stream has ended</p>
            <p className="mt-1 text-sm text-white/60">This live stream is no longer available.</p>
            {errorDetails && (
              <p className="mt-4 max-w-md break-all rounded border border-red-900/50 bg-red-950/80 px-3 py-1.5 font-mono text-xs text-red-300">
                Details: {errorDetails}
              </p>
            )}
            <p className="mt-2 font-mono text-xs text-white/40">URL: {playbackUrl}</p>
          </div>
        )}
      </div>

      {/* Stream info below player */}
      <div className="bg-white p-4">
        <div className="flex items-start gap-3">
          {channelAvatar ? (
            <img src={channelAvatar} alt={channelName || ''} className="h-10 w-10 rounded-full object-cover" />
          ) : (
            <div className="flex h-10 w-10 items-center justify-center rounded-full bg-primary/10 text-sm font-bold text-primary">
              {channelName?.charAt(0).toUpperCase() || '?'}
            </div>
          )}
          <div className="min-w-0 flex-1">
            <h3 className="line-clamp-2 text-base font-bold text-foreground">{title}</h3>
            {channelName && <p className="mt-0.5 text-sm text-muted-foreground">{channelName}</p>}
          </div>
        </div>
      </div>
    </div>
  );
}
