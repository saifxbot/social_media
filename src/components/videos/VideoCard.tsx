'use client';

import { useCallback, useState } from 'react';
import { formatDistanceToNow } from 'date-fns';
import type { ApiVideo } from '@/app/(protected)/videos/types';
import { AmanahShortsCard, AmanahVideoCard } from '@/components/shared/amanah';
import { VideoCardMenu } from '@/components/videos/VideoCardMenu';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';
import { useLocale, useTranslations } from 'next-intl';

function formatViewCount(count: number): string {
  if (count >= 1_000_000) return `${(count / 1_000_000).toFixed(1)}M`;
  if (count >= 1_000) return `${(count / 1_000).toFixed(1)}K`;
  return `${count}`;
}

function formatDuration(seconds: number): string {
  const hours = Math.floor(seconds / 3600);
  const minutes = Math.floor((seconds % 3600) / 60);
  const remainingSeconds = seconds % 60;
  if (hours > 0) {
    return `${hours}:${minutes.toString().padStart(2, '0')}:${remainingSeconds.toString().padStart(2, '0')}`;
  }
  return `${minutes}:${remainingSeconds.toString().padStart(2, '0')}`;
}

interface VideoCardProps {
  video: ApiVideo;
  totalVideos?: number;
  variant?: 'default' | 'square' | 'shorts';
  /**
   * Story presentation (feed stories row): show only the title and views.
   * Duration and publish date are hidden so viewers don't skip stories based on
   * length or age; the date is still shown once the story is opened.
   */
  story?: boolean;
  onResultOpen?: () => void;
}

export function VideoCard({ video, totalVideos, variant = 'default', story = false, onResultOpen }: VideoCardProps) {
  const t = useTranslations('videos');
  const locale = useLocale();
  const dateLocale = getDateFnsLocale(locale);
  const [hidden, setHidden] = useState(false);
  const videoUrl = video.url || video.sources?.[0]?.src || null;
  const targetPostId = video.postId || video.id;
  const creatorName = video.channel?.name || video.uploader?.name || undefined;
  const creatorAvatar = video.channel?.avatar || video.uploader?.profilePhoto;
  const timeAgo = (() => {
    const date = new Date(video.createdAt);
    if (Number.isNaN(date.getTime())) return '';
    try {
      return formatDistanceToNow(date, { addSuffix: true, locale: dateLocale });
    } catch {
      return '';
    }
  })();
  const views = t('views', { count: formatViewCount(video.stats?.views ?? 0) });
  const duration = video.duration != null ? formatDuration(video.duration) : undefined;
  const shareUrl =
    typeof window !== 'undefined'
      ? `${window.location.origin}/videos?post=${video.postId ?? ''}`
      : `/videos?post=${video.postId ?? ''}`;

  const handleOpen = useCallback(() => {
    if (!targetPostId) return;
    onResultOpen?.();
    const url = new URL(window.location.href);
    url.searchParams.set('post', String(targetPostId));
    if (variant === 'shorts') url.searchParams.set('player', 'shorts');
    else url.searchParams.delete('player');
    // Updating modal state must keep the loaded feed instead of fetching a new server page.
    window.history.pushState(null, '', url);
  }, [targetPostId, variant, onResultOpen]);
  const handleNotInterested = useCallback(() => setHidden(true), []);

  if (hidden) return null;

  const menu = (
    <VideoCardMenu
      shareUrl={shareUrl}
      videoId={video.id}
      initIsInWatchLater={video.isInWatchLater}
      title={video.title}
      reportTargetType="VIDEO"
      reportTargetId={video.id}
      onNotInterested={handleNotInterested}
      overlaid={variant === 'shorts'}
    />
  );

  if (variant === 'shorts') {
    return (
      <AmanahShortsCard
        thumbnail={video.thumbnail}
        videoUrl={videoUrl}
        title={video.title}
        views={story ? views : `${views} · ${timeAgo}`}
        duration={story ? undefined : duration}
        onClick={handleOpen}
        aria-label={video.title}
        action={menu}
        policy={video}
      />
    );
  }

  return (
    <AmanahVideoCard
      thumbnail={video.thumbnail || undefined}
      videoUrl={videoUrl}
      alt={video.title}
      title={video.title}
      duration={totalVideos ? `${totalVideos} videos` : duration}
      authorName={variant === 'square' ? undefined : creatorName}
      authorAvatar={variant === 'square' ? undefined : creatorAvatar}
      metadata={variant === 'square' ? undefined : `${views} · ${timeAgo}`}
      action={menu}
      onOpen={handleOpen}
      aspectRatio={variant === 'square' ? 'square' : 'video'}
      policy={video}
      className={variant === 'square' ? 'max-w-[230px]' : undefined}
    />
  );
}
