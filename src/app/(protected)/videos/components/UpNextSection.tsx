'use client';

import React, { useEffect, useRef, useState, useCallback } from 'react';
import { ChevronDown } from 'lucide-react';
import { NO_THUMBNAIL } from '@/app/(protected)/videos/constants';
import { useTranslations } from 'next-intl';
import { ApiVideo } from '../types';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';

interface UpNextSectionProps {
  videos: ApiVideo[];
  currentVideoId?: number;
  onVideoClick: (video: ApiVideo) => void;
  formatViews: (views: number) => string;
  timeAgo: (date: string) => string;
  title?: string;
}

interface UpNextVideoItemProps {
  video: ApiVideo;
  isCurrent: boolean;
  onVideoClick: (video: ApiVideo) => void;
  formatViews: (views: number) => string;
  timeAgo: (date: string) => string;
}

function UpNextVideoItem({ video, isCurrent, onVideoClick, formatViews, timeAgo }: UpNextVideoItemProps) {
  const t = useTranslations('videos');
  const handleClick = useCallback(() => {
    if (!isCurrent) {
      onVideoClick(video);
    }
  }, [isCurrent, onVideoClick, video]);

  const handleKeyDown = useCallback(
    (e: React.KeyboardEvent) => {
      if ((e.key === 'Enter' || e.key === ' ') && !isCurrent) {
        onVideoClick(video);
      }
    },
    [isCurrent, onVideoClick, video],
  );

  return (
    <div
      role="button"
      tabIndex={isCurrent ? -1 : 0}
      onClick={handleClick}
      onKeyDown={handleKeyDown}
      className={`flex gap-2 rounded-lg p-2 transition-colors ${
        isCurrent ? 'border border-primary/20 bg-primary/10' : 'cursor-pointer hover:bg-accent'
      }`}>
      <div className="relative flex-shrink-0">
        <div className="flex aspect-video w-40 items-center justify-center overflow-hidden rounded-lg bg-muted">
          {video.thumbnail ? (
            <img src={video.thumbnail} alt={video.title} className="h-full w-full object-cover" />
          ) : (
            <video src={video.url} muted playsInline preload="metadata" className="h-full w-full object-cover" />
          )}
        </div>
        <VideoPolicyThumbnailOverlay policy={video} />

        {video.duration && (
          <div className="absolute bottom-1 right-1 rounded bg-black/80 px-1.5 py-0.5 text-xs text-white">
            {Math.floor(video.duration / 60)}:{String(video.duration % 60).padStart(2, '0')}
          </div>
        )}

        {isCurrent && (
          <div className="absolute left-1 top-1 rounded bg-primary px-2 py-0.5 text-xs text-primary-foreground">
            {t('nowPlaying')}
          </div>
        )}
      </div>

      <div className="min-w-0 flex-1">
        <h4 className="mb-1 line-clamp-2 text-foreground">{video.title}</h4>
        <p className="text-sm text-muted-foreground">{video.channel?.name || t('unknown')}</p>
        <p className="text-sm text-muted-foreground">
          {t('views', { count: formatViews(video.stats.views) })} · {timeAgo(video.createdAt)}
        </p>
      </div>
    </div>
  );
}

export function UpNextSection({
  videos,
  currentVideoId,
  onVideoClick,
  formatViews,
  timeAgo,
  title,
}: UpNextSectionProps) {
  const t = useTranslations('videos');
  const sectionTitle = title ?? t('upNext');
  const [showScrollIndicator, setShowScrollIndicator] = useState(false);
  const scrollRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const element = scrollRef.current;
    const checkScroll = () => {
      if (!element) return;
      const { scrollTop, scrollHeight, clientHeight } = element;
      setShowScrollIndicator(scrollHeight > clientHeight && scrollTop < scrollHeight - clientHeight - 10);
    };

    checkScroll();
    element?.addEventListener('scroll', checkScroll);
    window.addEventListener('resize', checkScroll);

    return () => {
      element?.removeEventListener('scroll', checkScroll);
      window.removeEventListener('resize', checkScroll);
    };
  }, [videos]);

  return (
    <div className="overflow-hidden rounded-lg border border-border bg-card">
      <div className="border-b border-border p-4">
        <h2 className="text-foreground">{sectionTitle}</h2>
      </div>

      {videos.length === 0 ? (
        <div className="p-6 text-center text-muted-foreground">🎉 You’re all caught up</div>
      ) : (
        <div className="relative">
          <div ref={scrollRef} className="max-h-[600px] overflow-y-auto px-2">
            <div className="space-y-2 py-2">
              {videos.map((video) => {
                const isCurrent = video.id === currentVideoId;

                return (
                  <UpNextVideoItem
                    key={video.id}
                    video={video}
                    isCurrent={isCurrent}
                    onVideoClick={onVideoClick}
                    formatViews={formatViews}
                    timeAgo={timeAgo}
                  />
                );
              })}
            </div>
          </div>

          {showScrollIndicator && (
            <div className="pointer-events-none absolute bottom-0 left-0 right-0 flex h-12 items-end justify-center bg-gradient-to-t from-card to-transparent pb-2">
              <ChevronDown className="h-5 w-5 animate-bounce text-muted-foreground" />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
