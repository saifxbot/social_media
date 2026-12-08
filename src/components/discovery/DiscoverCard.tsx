'use client';

import { useCallback, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ImageOff, Video, Layers } from 'lucide-react';
import { formatDistanceToNow } from 'date-fns';
import { useLocale, useTranslations } from 'next-intl';
import { GetPost } from '@/types/definitions';
import { VideoCardMenu } from '@/components/videos/VideoCardMenu';
import { AmanahBadge, AmanahMediaTile, AmanahShortsCard } from '@/components/shared/amanah';
import { getDateFnsLocale } from '@/i18n/dateFnsLocale';

function getPreviewUrl(url: string) {
  return url.includes('_720p') ? url.replace('_720p', '_480p') : url;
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

export function DiscoverCard({
  post,
  variant = 'default',
  onOpenPost,
}: {
  post: GetPost;
  variant?: 'default' | 'shorts' | 'grid';
  onOpenPost?: (post: GetPost) => void;
}) {
  const t = useTranslations('videos');
  const tDiscover = useTranslations('discover');
  const locale = useLocale();
  const dateLocale = getDateFnsLocale(locale);
  const router = useRouter();
  const [hidden, setHidden] = useState(false);
  const firstMedia = post.visualMedia[0];
  const isVideo = firstMedia?.type === 'VIDEO';
  const title = post.content || post.description || tDiscover('postFallback', { id: post.id });
  const views = firstMedia?.views;
  const duration = firstMedia?.duration;
  const timeAgo = formatDistanceToNow(new Date(post.createdAt), { addSuffix: true, locale: dateLocale });
  const viewsLabel = views !== undefined ? formatViews(views, t) : undefined;

  const onOpen = useCallback(() => {
    if (onOpenPost) onOpenPost(post);
    else {
      const params = new URLSearchParams();
      params.set('post', String(post.id));
      if (variant === 'shorts' || post.postType === 'SHORT') params.set('player', 'shorts');
      router.push(`/discover?${params.toString()}`, { scroll: false });
    }
  }, [onOpenPost, post, router, variant]);
  const handleNotInterested = useCallback(() => setHidden(true), []);
  const shareUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/discover?post=${post.id}` : `/discover?post=${post.id}`;

  if (hidden) return null;
  if (variant === 'shorts') {
    return (
      <AmanahShortsCard
        thumbnail={firstMedia?.thumbnail}
        videoUrl={firstMedia ? getPreviewUrl(firstMedia.url) : undefined}
        title={title}
        views={viewsLabel}
        duration={duration ? formatDuration(duration) : undefined}
        onClick={onOpen}
        policy={firstMedia}
      />
    );
  }

  if (variant === 'grid' || variant === 'default') {
    return (
      <div 
        onClick={onOpen}
        className="group relative cursor-pointer overflow-hidden rounded-2xl bg-[var(--amanah-surface-raised)] transition-all duration-300 hover:shadow-md aspect-square w-full">
        <AmanahMediaTile
          src={!isVideo ? firstMedia?.url : undefined}
          videoSrc={isVideo && firstMedia ? getPreviewUrl(firstMedia.url) : undefined}
          poster={isVideo ? firstMedia?.thumbnail || undefined : undefined}
          alt={title}
          type={isVideo ? 'video' : 'image'}
          aspectRatio="1/1"
          onOpen={onOpen}
          showTypeBadge={false}
          policy={isVideo ? firstMedia : undefined}
          className="h-full w-full bg-[var(--amanah-media-placeholder)]"
          mediaClassName="h-full w-full object-cover transition-transform duration-500 group-hover:scale-105"
          emptyFallback={
            <div className="flex h-full w-full items-center justify-center text-[var(--amanah-text-muted)]">
              <ImageOff className="h-10 w-10" />
            </div>
          }>
          <div className="pointer-events-none absolute inset-0 bg-black/5 transition-colors group-hover:bg-black/15" />

          {/* Top-right Content Type Overlay Badge (Video / Gallery) */}
          <div className="absolute right-3 top-3 z-10 flex items-center justify-center rounded-lg p-1.5 backdrop-blur-xs text-white">
            {isVideo ? (
              <Video className="h-4 w-4 drop-shadow-md" />
            ) : (
              <Layers className="h-4 w-4 drop-shadow-md" />
            )}
          </div>

          {/* Optional bottom duration for video */}
          {isVideo && duration != null && (
            <div className="absolute bottom-2.5 left-2.5 z-10">
              <AmanahBadge
                variant="neutral"
                className="bg-black/60 backdrop-blur-xs text-white text-[10px] font-semibold border-none px-2 py-0.5">
                {formatDuration(duration)}
              </AmanahBadge>
            </div>
          )}
        </AmanahMediaTile>
      </div>
    );
  }

  return (
    <div className="flex h-full w-full flex-col gap-3">
      {/* Thumbnail */}
      <AmanahMediaTile
        src={!isVideo ? firstMedia?.url : undefined}
        videoSrc={isVideo && firstMedia ? getPreviewUrl(firstMedia.url) : undefined}
        poster={isVideo ? firstMedia?.thumbnail || undefined : undefined}
        alt={title}
        type={isVideo ? 'video' : 'image'}
        aspectRatio="9/16"
        onOpen={onOpen}
        showTypeBadge={false}
        policy={isVideo ? firstMedia : undefined}
        className="group/card bg-[var(--amanah-media-placeholder)]"
        mediaClassName="transition-transform duration-300 group-hover/card:scale-[1.03]"
        emptyFallback={
          <div className="flex h-full w-full items-center justify-center text-[var(--amanah-text-muted)]">
            <ImageOff className="h-10 w-10" />
          </div>
        }>
        <div className="pointer-events-none absolute inset-0 bg-black/10 transition-colors group-hover/card:bg-black/20" />

        {isVideo && duration != null && (
          <div className="absolute bottom-2 left-2 z-10">
            <AmanahBadge
              variant="neutral"
              className="bg-[var(--amanah-scrim-strong)] text-[var(--amanah-on-media)] text-[11px] font-semibold">
              {formatDuration(duration)}
            </AmanahBadge>
          </div>
        )}

        {/* Three-dots menu absolute positioned top right (for shorts) */}
        {variant === 'shorts' && firstMedia && (
          <div className="absolute right-2 top-2 z-10 shrink-0" onClick={(e) => e.stopPropagation()}>
            <VideoCardMenu
              shareUrl={shareUrl}
              videoId={firstMedia.videoId}
              initIsInWatchLater={firstMedia.isInWatchLater}
              title={title}
              reportTargetType="POST"
              reportTargetId={post.id}
              onNotInterested={handleNotInterested}
              overlaid
            />
          </div>
        )}
      </AmanahMediaTile>

      {/* Details Row */}
      {variant === 'shorts' ? (
        /* Title + meta for shorts — full width, no avatar, no inline menu */
        <button type="button" className="min-w-0 cursor-pointer px-1 pb-1 text-left" onClick={onOpen}>
          <p className="line-clamp-2 text-sm font-semibold leading-snug text-foreground">{title}</p>
          <p className="mt-1 truncate text-xs text-muted-foreground">{post.user.name}</p>
          <p className="truncate text-xs text-muted-foreground">
            {isVideo && viewsLabel ? `${viewsLabel} · ${timeAgo}` : timeAgo}
          </p>
        </button>
      ) : (
        /* Info row for standard videos/posts: avatar | title+meta | three-dots */
        <div className="flex min-h-[78px] items-start gap-3 px-1 pb-1">
          {/* Avatar — clicking opens post */}
          <button
            type="button"
            className="mt-0.5 shrink-0 cursor-pointer"
            onClick={onOpen}
            aria-label={title}>
            {post.user.profilePhoto ? (
              <img src={post.user.profilePhoto} alt={post.user.name} className="h-9 w-9 rounded-full object-cover" />
            ) : (
              <div className="flex h-9 w-9 items-center justify-center rounded-full bg-primary/10 text-sm font-semibold text-primary">
                {(post.user.name || '?').trim().charAt(0).toUpperCase()}
              </div>
            )}
          </button>

          {/* Title + meta — clicking opens post */}
          <button type="button" className="min-w-0 flex-1 cursor-pointer text-left" onClick={onOpen}>
            <p className="line-clamp-2 min-h-10 text-sm font-semibold leading-snug text-foreground">{title}</p>
            <p className="mt-1 truncate text-xs text-muted-foreground">{post.user.name}</p>
            <p className="truncate text-xs text-muted-foreground">
              {isVideo && viewsLabel ? `${viewsLabel} · ${timeAgo}` : timeAgo}
            </p>
          </button>

          {/* Three-dots menu — always visible, right side */}
          {firstMedia && (
            <div className="shrink-0">
              <VideoCardMenu
                shareUrl={shareUrl}
                videoId={firstMedia.videoId}
                initIsInWatchLater={firstMedia.isInWatchLater}
                title={title}
                reportTargetType="POST"
                reportTargetId={post.id}
                onNotInterested={handleNotInterested}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}

