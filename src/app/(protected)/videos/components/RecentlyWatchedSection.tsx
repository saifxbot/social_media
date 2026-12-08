'use client';

import { useRef } from 'react';
import { ChevronLeft, ChevronRight } from 'lucide-react';

interface WatchedVideo {
  id: string;
  title: string;
  thumbnail: string;
  channelName: string;
  duration?: string;
  watchProgress?: number; // 0-100
}

interface RecentlyWatchedSectionProps {
  videos: WatchedVideo[];
  onVideoClick?: (video: WatchedVideo) => void;
}

export function RecentlyWatchedSection({ videos, onVideoClick }: RecentlyWatchedSectionProps) {
  const scrollRef = useRef<HTMLDivElement>(null);

  const scroll = (direction: 'left' | 'right') => {
    if (scrollRef.current) {
      const scrollAmount = 400;
      scrollRef.current.scrollBy({
        left: direction === 'left' ? -scrollAmount : scrollAmount,
        behavior: 'smooth',
      });
    }
  };

  if (videos.length === 0) return null;

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card/50">
      <div className="border-b border-border p-4">
        <h2 className="text-foreground">Recently Watched</h2>
      </div>

      <div className="group relative">
        {/* Left scroll button */}
        <button
          onClick={() => scroll('left')}
          className="absolute left-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 opacity-0 shadow-lg transition-opacity hover:bg-card group-hover:opacity-100"
          aria-label="Scroll left">
          <ChevronLeft className="h-5 w-5 text-foreground" />
        </button>

        {/* Horizontal scroll container */}
        <div
          ref={scrollRef}
          className="scrollbar-hide overflow-x-auto px-4 py-4"
          style={{ scrollbarWidth: 'none', msOverflowStyle: 'none' }}>
          <div className="flex gap-3">
            {videos.map((video) => (
              <div
                key={video.id}
                onClick={() => onVideoClick?.(video)}
                className="w-64 flex-shrink-0 cursor-pointer transition-opacity hover:opacity-80">
                <div className="relative mb-2">
                  <div className="aspect-video w-full overflow-hidden rounded-lg bg-muted">
                    <img src={video.thumbnail} alt={video.title} className="h-full w-full object-cover" />
                  </div>

                  {video.duration && (
                    <div className="absolute bottom-2 right-2 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
                      {video.duration}
                    </div>
                  )}

                  {video.watchProgress !== undefined && video.watchProgress > 0 && (
                    <div className="absolute bottom-0 left-0 right-0 h-1 bg-muted/50">
                      <div className="h-full bg-primary" style={{ width: `${video.watchProgress}%` }} />
                    </div>
                  )}
                </div>

                <h4 className="mb-1 line-clamp-2 text-sm text-foreground">{video.title}</h4>
                <p className="text-xs text-muted-foreground">{video.channelName}</p>
              </div>
            ))}
          </div>
        </div>

        {/* Right scroll button */}
        <button
          onClick={() => scroll('right')}
          className="absolute right-2 top-1/2 z-10 flex h-10 w-10 -translate-y-1/2 items-center justify-center rounded-full border border-border bg-card/90 opacity-0 shadow-lg transition-opacity hover:bg-card group-hover:opacity-100"
          aria-label="Scroll right">
          <ChevronRight className="h-5 w-5 text-foreground" />
        </button>
      </div>
    </div>
  );
}
