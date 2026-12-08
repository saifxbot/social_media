'use client';

import React, { useState, useEffect, useRef } from 'react';
import { formatDistanceToNow } from 'date-fns';
import { Search, Trash2, Heart, RefreshCw, AlertCircle, Video, MoreVertical } from 'lucide-react';
import Link from 'next/link';
import { AmanahButton, AmanahEmptyState, AmanahInput } from '@/components/shared/amanah';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import { useLocale, useTranslations } from 'next-intl';

interface WatchHistoryVideo {
  id: number;
  postId: number | null;
  title: string;
  description: string | null;
  thumbnail: string | null;
  duration: number | null;
  lastWatchedAt: string;
  createdAt: string;
  url: string | null;
  uploader: { id: string; name: string; username: string; profilePhoto: string | null } | null;
  channel: { id: string; name: string; handle: string; avatar?: string | null } | null;
  stats: { views: number; comments: number } | null;
  videoLikes: number;
  likedByMe: boolean;
  aspectRatio: string | null;
  width: number | null;
  height: number | null;
  /** Admin-set video policy (see src/lib/moderation/videoPolicy.ts). */
  isAgeRestricted?: boolean;
  isSensitive?: boolean;
}

function formatViews(
  count: number,
  t: (key: 'views' | 'viewsMillions' | 'viewsThousands', values: { count: string | number }) => string,
): string {
  if (count >= 1_000_000) return t('viewsMillions', { count: (count / 1_000_000).toFixed(1) });
  if (count >= 1_000) return t('viewsThousands', { count: (count / 1_000).toFixed(1) });
  return t('views', { count });
}

function formatDuration(seconds: number): string {
  const h = Math.floor(seconds / 3600);
  const m = Math.floor((seconds % 3600) / 60);
  const s = seconds % 60;
  if (h > 0) return `${h}:${m.toString().padStart(2, '0')}:${s.toString().padStart(2, '0')}`;
  return `${m}:${s.toString().padStart(2, '0')}`;
}

const WatchHistory: React.FC = () => {
  const t = useTranslations('settings');
  const tVideos = useTranslations('videos');
  const [videos, setVideos] = useState<WatchHistoryVideo[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');

  async function fetchHistory() {
    try {
      setIsLoading(true);
      setError(null);
      const res = await fetch('/api/videos/history');
      if (!res.ok) throw new Error('Failed to fetch watch history');
      const data = await res.json();
      setVideos(data.videos || data.history || []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load watch history');
    } finally {
      setIsLoading(false);
    }
  }

  useEffect(() => {
    fetchHistory();
  }, []);

  const handleDeleteItem = async (videoId: number) => {
    try {
      setVideos((prev) => prev.filter((v) => v.id !== videoId));
      const res = await fetch(`/api/videos/history/${videoId}`, {
        method: 'DELETE',
      });
      if (!res.ok) fetchHistory();
    } catch {
      fetchHistory();
    }
  };

  const handleClearAll = async () => {
    if (!confirm(t('clearWatchHistoryConfirm'))) return;
    try {
      setVideos([]);
      const res = await fetch('/api/videos/history/clear', {
        method: 'DELETE',
      });
      if (!res.ok) fetchHistory();
    } catch {
      fetchHistory();
    }
  };

  const handleLikeToggle = async (videoId: number, currentLiked: boolean) => {
    try {
      setVideos((prev) =>
        prev.map((v) =>
          v.id === videoId
            ? {
                ...v,
                likedByMe: !currentLiked,
                videoLikes: currentLiked ? v.videoLikes - 1 : v.videoLikes + 1,
              }
            : v,
        ),
      );

      const res = await fetch(`/api/videos/${videoId}/like`, {
        method: 'POST',
      });
      if (!res.ok) {
        setVideos((prev) =>
          prev.map((v) =>
            v.id === videoId
              ? {
                  ...v,
                  likedByMe: currentLiked,
                  videoLikes: currentLiked ? v.videoLikes : v.videoLikes - 1,
                }
              : v,
          ),
        );
      }
    } catch (err) {
      console.error('Failed to toggle like:', err);
    }
  };

  const filteredVideos = videos.filter((video) => {
    if (!searchQuery) return true;
    const q = searchQuery.toLowerCase();
    return (
      video.title?.toLowerCase().includes(q) ||
      video.description?.toLowerCase().includes(q) ||
      video.uploader?.name?.toLowerCase().includes(q) ||
      video.channel?.name?.toLowerCase().includes(q)
    );
  });

  const shorts = filteredVideos.filter(
    (video) =>
      video.aspectRatio === '9:16' || (video.height != null && video.width != null && video.height > video.width),
  );

  const regularVideos = filteredVideos.filter(
    (video) =>
      !(video.aspectRatio === '9:16' || (video.height != null && video.width != null && video.height > video.width)),
  );

  return (
    <div className="min-h-screen bg-transparent">
      {/* Header */}
      <header className="mb-6">
        <h1 className="text-3xl font-bold text-[var(--amanah-text)]">{t('watchHistoryTitle')}</h1>
        <p className="text-sm text-[var(--amanah-text-muted)] mt-1">{t('watchHistoryDescription')}</p>
      </header>

      {/* Search & Clear Bar */}
      <div className="mb-8 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="relative flex-1 w-full">
          <AmanahInput
            placeholder={t('searchWatchHistory')}
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            leadingIcon={<Search className="h-4 w-4" />}
          />
        </div>
        {videos.length > 0 && (
          <AmanahButton
            variant="outline"
            size="medium"
            leadingIcon={<Trash2 size={16} />}
            onClick={handleClearAll}
            className="shrink-0 w-full sm:w-auto text-red-600 border-red-200 hover:bg-red-50 dark:border-red-900/40 dark:hover:bg-red-950/20">
            {t('clearWatchHistory')}
          </AmanahButton>
        )}
      </div>

      {isLoading ? (
        <div className="py-12 text-center">
          <div className="mb-4 inline-flex animate-pulse rounded-full bg-[var(--amanah-surface-raised)] p-4">
            <RefreshCw className="h-8 w-8 text-[var(--amanah-text-muted)] animate-spin" />
          </div>
          <p className="text-sm text-[var(--amanah-text-muted)]">{t('loadingWatchHistory')}</p>
        </div>
      ) : error ? (
        <AmanahEmptyState
          icon={<AlertCircle className="h-8 w-8 text-red-500" />}
          title={t('couldNotLoadWatchHistory')}
          description={error}
          actionLabel={t('retry')}
          onAction={fetchHistory}
        />
      ) : filteredVideos.length > 0 ? (
        <div className="space-y-10 pb-12">
          {/* Regular Videos Section */}
          {regularVideos.length > 0 && (
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
              {regularVideos.map((video) => (
                <WatchHistoryCard
                  key={video.id}
                  video={video}
                  onDelete={() => handleDeleteItem(video.id)}
                  onLikeToggle={() => handleLikeToggle(video.id, video.likedByMe)}
                />
              ))}
            </div>
          )}

          {/* Shorts Section */}
          {shorts.length > 0 && (
            <div className="space-y-4">
              <h3 className="text-lg font-bold text-[var(--amanah-text)]">{tVideos('shorts')}</h3>
              <div className="grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                {shorts.map((video) => (
                  <WatchHistoryCardPortrait key={video.id} video={video} onDelete={() => handleDeleteItem(video.id)} />
                ))}
              </div>
            </div>
          )}
        </div>
      ) : (
        <AmanahEmptyState
          icon={<Search className="h-8 w-8 text-[var(--amanah-text-muted)]" />}
          title={searchQuery ? t('noVideosFound') : t('noWatchHistoryYet')}
          description={searchQuery ? t('tryAdjustingSearch') : t('watchHistoryEmptyHint')}
        />
      )}
    </div>
  );
};

const WatchHistoryCard: React.FC<{
  video: WatchHistoryVideo;
  onDelete: () => void;
  onLikeToggle?: () => void;
}> = ({ video, onDelete }) => {
  const t = useTranslations('settings');
  const tVideos = useTranslations('videos');
  const dateLocale = getDateFnsLocale(useLocale());
  const [showMenu, setShowMenu] = useState(false);
  const dropdownRef = useRef<HTMLDivElement>(null);

  // Close dropdown on outside click
  useEffect(() => {
    if (!showMenu) return;
    function handleOutside(e: MouseEvent) {
      if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
        setShowMenu(false);
      }
    }
    document.addEventListener('mousedown', handleOutside);
    return () => document.removeEventListener('mousedown', handleOutside);
  }, [showMenu]);

  const playUrl = video.postId ? `/videos?post=${video.postId}` : '/videos';
  const authorName = video.channel?.name || video.uploader?.name || 'Amanah Creator';
  const authorAvatar = video.channel?.avatar || video.uploader?.profilePhoto;
  const avatarInitial = (authorName[0] || '?').toUpperCase();
  const timeAgo = formatDistanceToNow(new Date(video.createdAt), { addSuffix: true, locale: dateLocale });

  return (
    <div className="group/card flex h-full w-full flex-col gap-3">
      {/* Thumbnail */}
      <div className="relative aspect-video w-full overflow-hidden rounded-2xl bg-muted">
        {video.thumbnail ? (
          <img
            src={video.thumbnail}
            alt={video.title}
            loading="lazy"
            decoding="async"
            className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
          />
        ) : video.url ? (
          <video
            src={video.url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-[1.03]"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-200 text-slate-400">
            <Video className="h-10 w-10" />
          </div>
        )}
        <VideoPolicyThumbnailOverlay policy={video} />

        <div className="pointer-events-none absolute inset-0 bg-black/10 transition-colors group-hover/card:bg-black/20" />

        {/* Center Hover Play Icon */}
        <Link
          href={playUrl}
          className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover/card:bg-black/20">
          <svg
            className="opacity-0 transition-opacity group-hover/card:opacity-100"
            width="40"
            height="40"
            viewBox="0 0 62 65"
            fill="none"
            xmlns="http://www.w3.org/2000/svg">
            <path
              d="M56.5792 23.8983C58.1402 24.7283 59.4459 25.9675 60.3564 27.483C61.2669 28.9984 61.748 30.733 61.748 32.501C61.748 34.269 61.2669 36.0036 60.3564 37.519C59.4459 39.0345 58.1402 40.2737 56.5792 41.1038L14.9402 63.7465C8.2355 67.3963 0 62.6513 0 55.147V9.85825C0 2.35075 8.2355 -2.391 14.9402 1.25225L56.5792 23.8983Z"
              fill="white"
            />
          </svg>
        </Link>

        {/* Duration badge — bottom left */}
        {video.duration != null && (
          <div className="absolute bottom-2 left-2 z-10 rounded bg-black/70 px-1.5 py-0.5 text-[11px] font-semibold leading-tight text-white">
            {formatDuration(video.duration)}
          </div>
        )}
      </div>

      {/* Info Row: Avatar | Title + Author + Views/Time | Three-dots */}
      <div className="flex min-h-[78px] items-start gap-3 px-1 pb-1">
        {/* Avatar */}
        <Link href={playUrl} className="mt-0.5 shrink-0">
          {authorAvatar ? (
            <img src={authorAvatar} alt={authorName} className="h-9 w-9 rounded-full object-cover" />
          ) : (
            <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
              {avatarInitial}
            </div>
          )}
        </Link>

        {/* Title + Meta */}
        <div className="min-w-0 flex-1">
          <Link href={playUrl}>
            <h2 className="line-clamp-2 text-sm font-semibold leading-snug text-foreground hover:text-primary transition-colors">
              {video.title}
            </h2>
          </Link>
          <p className="mt-1 truncate text-xs text-muted-foreground">{authorName}</p>
          <p className="truncate text-xs text-muted-foreground">
            {video.stats?.views !== undefined ? `${formatViews(video.stats.views, tVideos)} · ${timeAgo}` : timeAgo}
          </p>
        </div>

        {/* Three-dots menu */}
        <div ref={dropdownRef} className="relative shrink-0">
          <button
            type="button"
            onClick={(e) => {
              e.preventDefault();
              e.stopPropagation();
              setShowMenu((o) => !o);
            }}
            className="flex h-8 w-8 items-center justify-center rounded-full text-muted-foreground transition-colors hover:bg-accent hover:text-foreground"
            title={tVideos('moreOptions')}>
            <MoreVertical size={16} />
          </button>
          {showMenu && (
            <div className="absolute right-0 top-8 z-50 w-48 rounded-xl border border-gray-200 bg-white p-1 shadow-lg dark:border-gray-800 dark:bg-gray-900">
              <button
                onClick={() => {
                  setShowMenu(false);
                  onDelete();
                }}
                className="flex w-full items-center gap-2 rounded-lg px-3 py-2 text-left text-xs font-semibold text-red-600 hover:bg-red-50 dark:text-red-400 dark:hover:bg-red-950/20">
                <Trash2 size={14} />
                <span>{t('removeFromWatchHistory')}</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};

const WatchHistoryCardPortrait: React.FC<{
  video: WatchHistoryVideo;
  onDelete: () => void;
}> = ({ video, onDelete }) => {
  const t = useTranslations('settings');
  const playUrl = video.postId ? `/videos?post=${video.postId}` : '/videos';

  return (
    <div className="group/card relative flex w-full flex-col gap-2">
      {/* Thumbnail area */}
      <div className="relative overflow-hidden rounded-2xl bg-muted aspect-[9/16] w-full">
        {video.thumbnail ? (
          <img
            src={video.thumbnail}
            alt={video.title}
            className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
          />
        ) : video.url ? (
          <video
            src={video.url}
            muted
            playsInline
            preload="metadata"
            className="h-full w-full object-cover transition-transform duration-300 group-hover/card:scale-105"
          />
        ) : (
          <div className="flex h-full w-full items-center justify-center bg-slate-200 text-slate-400">
            <Video className="h-10 w-10" />
          </div>
        )}
        <VideoPolicyThumbnailOverlay policy={video} />

        {/* Hover Play Icon overlay */}
        <Link
          href={playUrl}
          className="absolute inset-0 flex items-center justify-center bg-black/0 transition-colors group-hover/card:bg-black/25">
          <svg
            className="opacity-0 transition-opacity group-hover/card:opacity-100"
            width="32"
            height="32"
            viewBox="0 0 62 65"
            fill="none"
            xmlns="http://www.w3.org/2000/svg">
            <path
              d="M56.5792 23.8983C58.1402 24.7283 59.4459 25.9675 60.3564 27.483C61.2669 28.9984 61.748 30.733 61.748 32.501C61.748 34.269 61.2669 36.0036 60.3564 37.519C59.4459 39.0345 58.1402 40.2737 56.5792 41.1038L14.9402 63.7465C8.2355 67.3963 0 62.6513 0 55.147V9.85825C0 2.35075 8.2355 -2.391 14.9402 1.25225L56.5792 23.8983Z"
              fill="white"
            />
          </svg>
        </Link>

        {/* Trash button in top right of thumbnail */}
        <button
          onClick={(e) => {
            e.preventDefault();
            e.stopPropagation();
            onDelete();
          }}
          className="absolute right-2.5 top-2.5 z-10 flex h-7 w-7 items-center justify-center rounded-full bg-black/50 text-white md:opacity-0 md:group-hover/card:opacity-100 group-hover/card:opacity-100 transition-all hover:bg-red-600 shadow-sm"
          title={t('removeFromWatchHistory')}>
          <Trash2 size={13} />
        </button>
      </div>

      {/* Title */}
      <div className="p-1">
        <Link
          href={playUrl}
          className="text-xs font-semibold text-foreground hover:text-primary line-clamp-2 leading-snug transition-colors">
          {video.title}
        </Link>
      </div>
    </div>
  );
};

export default WatchHistory;
