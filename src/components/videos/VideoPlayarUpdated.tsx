import { useRef, useState, useEffect } from 'react';
import { Play, Pause, Volume2, VolumeX, Maximize } from 'lucide-react';
import { cn } from '@/lib/cn';

interface VideoPlayerUpdatedProps {
  videoClasses?: string;
  className?: string;
  src?: string;
  title?: string;
  poster?: string;
  videoId?: number;
}

export function VideoPlayerUpdated({ videoClasses, className, src, title, poster, videoId }: VideoPlayerUpdatedProps) {
  const videoRef = useRef<HTMLVideoElement | null>(null);

  const [isPlaying, setIsPlaying] = useState(false);
  const [progress, setProgress] = useState(0);
  const [duration, setDuration] = useState(0);
  const [isMuted, setIsMuted] = useState(false);

  const historySentRef = useRef(false);
  const lastProgressSentRef = useRef(0);
  const viewSentRef = useRef(false);

  useEffect(() => {
    historySentRef.current = false;
    lastProgressSentRef.current = 0;
    viewSentRef.current = false;
  }, [videoId]);

  const togglePlay = () => {
    if (!videoRef.current) return;

    if (videoRef.current.paused) {
      videoRef.current.play().catch((err) => console.error('Error playing video:', err));
    } else {
      videoRef.current.pause();
    }
  };

  const handlePlay = () => {
    setIsPlaying(true);
  };

  const handlePause = () => {
    setIsPlaying(false);
  };

  const handleTimeUpdate = () => {
    if (!videoRef.current) return;
    const video = videoRef.current;
    setProgress(video.currentTime);

    // Watch history and view tracking
    if (videoId) {
      const watchedSeconds = Math.floor(video.currentTime);
      const percent = video.duration ? watchedSeconds / video.duration : 0;

      // View count (10 seconds or 30%)
      if (!viewSentRef.current && (watchedSeconds >= 10 || percent >= 0.3)) {
        viewSentRef.current = true;
        fetch(`/api/videos/${videoId}/view`, { method: 'POST' })
          .then((res) => res.json())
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
        }).catch((err) => console.error('Error reporting watch history:', err));
      }

      // Watch history — every 5s update
      if (watchedSeconds > 0 && watchedSeconds - lastProgressSentRef.current >= 5) {
        lastProgressSentRef.current = watchedSeconds;
        fetch('/api/videos/history/watch', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ videoId, progress: watchedSeconds, completed: percent >= 0.9 }),
        }).catch((err) => console.error('Error reporting watch history update:', err));
      }
    }
  };

  const handleEnded = () => {
    setIsPlaying(false);
    if (!videoRef.current || !videoId) return;
    const video = videoRef.current;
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

  const handleLoadedMetadata = () => {
    if (!videoRef.current) return;
    setDuration(videoRef.current.duration);
  };

  const handleSeek = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!videoRef.current) return;
    const value = Number(e.target.value);
    videoRef.current.currentTime = value;
    setProgress(value);
  };

  const toggleMute = () => {
    if (!videoRef.current) return;
    videoRef.current.muted = !isMuted;
    setIsMuted(!isMuted);
  };

  const handleFullscreen = () => {
    if (!videoRef.current) return;
    videoRef.current.requestFullscreen();
  };

  const formatTime = (time: number) => {
    const minutes = Math.floor(time / 60);
    const seconds = Math.floor(time % 60);
    return `${minutes}:${seconds < 10 ? '0' : ''}${seconds}`;
  };

  return (
    <div className={cn('group relative mx-auto w-full max-w-6xl overflow-hidden rounded-2xl bg-black', className)}>
      {/* Video */}
      <video
        ref={videoRef}
        className={cn('h-[317px] w-full object-cover', videoClasses)}
        onTimeUpdate={handleTimeUpdate}
        onLoadedMetadata={handleLoadedMetadata}
        onPlay={handlePlay}
        onPause={handlePause}
        onEnded={handleEnded}
        src={
          src ??
          'https://media.istockphoto.com/id/1958708594/video/man-muslim-prayer-and-hands-in-home-for-faith-peace-or-calm-for-worship-praise-or-gratitude.mp4?s=mp4-640x640-is&k=20&c=tio8MmFxBYVclL-FyciCbfl_kAo5fX7bDHZQ_HZWlEc='
        }
        poster={poster}
      />

      {/* Center Play Button */}
      {!isPlaying && (
        <button onClick={togglePlay} className="absolute inset-0 flex items-center justify-center">
          <div className="rounded-full p-6 backdrop-blur-sm">
            <svg width="78" height="78" viewBox="0 0 78 78" fill="none" xmlns="http://www.w3.org/2000/svg">
              <g opacity="0.5">
                <path
                  d="M69.5792 30.3973C71.1402 31.2274 72.4459 32.4665 73.3564 33.982C74.2669 35.4974 74.748 37.2321 74.748 39C74.748 40.768 74.2669 42.5026 73.3564 44.0181C72.4459 45.5335 71.1402 46.7727 69.5792 47.6028L27.9402 70.2455C21.2355 73.8953 13 69.1503 13 61.646V16.3573C13 8.84977 21.2355 4.10802 27.9402 7.75127L69.5792 30.3973Z"
                  fill="white"
                />
              </g>
            </svg>
          </div>
        </button>
      )}

      {/* Overlay Text */}
      {title && (
        <div className="absolute bottom-24 left-8 max-w-xl text-white">
          <h2 className="max-w-[342px] text-xl font-normal leading-snug">{title}</h2>
        </div>
      )}

      {/* Controls */}
      <div className="absolute bottom-0 left-0 right-0 rounded-xl p-4 backdrop-blur-md transition">
        {/* Progress Bar */}
        <input
          type="range"
          min={0}
          max={duration}
          value={progress}
          onChange={handleSeek}
          className="mb-3 w-full accent-blue-500"
        />

        <div className="flex items-center justify-between text-white">
          <div className="flex items-center gap-4">
            {/* Play / Pause */}
            <button onClick={togglePlay}>
              {isPlaying ? <Pause className="h-5 w-5" /> : <Play className="h-5 w-5" />}
            </button>

            {/* Volume */}
            <button onClick={toggleMute}>
              {isMuted ? <VolumeX className="h-5 w-5" /> : <Volume2 className="h-5 w-5" />}
            </button>

            {/* Time */}
            <span className="text-sm">
              {formatTime(progress)} / {formatTime(duration)}
            </span>
          </div>

          {/* Fullscreen */}
          <button onClick={handleFullscreen}>
            <Maximize className="h-5 w-5" />
          </button>
        </div>
      </div>
    </div>
  );
}
