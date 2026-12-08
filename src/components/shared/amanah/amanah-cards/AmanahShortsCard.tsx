'use client';

import React from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahBadge, AmanahSkeleton, AmanahTypography } from '../AmanahPrimitives';
import { AmanahImage, AmanahImageFallback } from '../amanah-media/AmanahImage';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

export interface AmanahShortsCardProps extends React.HTMLAttributes<HTMLDivElement> {
  thumbnail?: string | null;
  videoUrl?: string | null;
  title: string;
  views?: number | string;
  duration?: string | number;
  loading?: boolean;
  onClick?: () => void;
  action?: React.ReactNode;
  className?: string;
  /** Admin-set age restriction / sensitive flags: blurs and labels the thumbnail. */
  policy?: Partial<VideoPolicy>;
}

export function AmanahShortsCard({
  thumbnail,
  videoUrl,
  title,
  views,
  duration,
  loading = false,
  onClick,
  action,
  className,
  policy,
  ...props
}: AmanahShortsCardProps) {
  if (loading) {
    return (
      <div className={cn('aspect-[9/16] w-full overflow-hidden rounded-2xl', className)}>
        <AmanahSkeleton className="h-full w-full rounded-none" />
      </div>
    );
  }

  return (
    <div
      {...props}
      className={cn(
        'group relative aspect-[9/16] w-full cursor-pointer overflow-hidden rounded-[var(--amanah-radius-media)] bg-[var(--amanah-media-placeholder)] shadow-[var(--amanah-shadow-1)] transition-transform duration-300 hover:scale-[1.02]',
        className,
      )}>
      {onClick && (
        <button
          type="button"
          onClick={onClick}
          aria-label={title}
          className="absolute inset-0 z-10 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-[var(--amanah-primary)]"
        />
      )}
      {thumbnail ? (
        <AmanahImage src={thumbnail} alt={title} variant="short" className="h-full w-full object-cover" />
      ) : videoUrl ? (
        <video src={`${videoUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
      ) : (
        <AmanahImageFallback variant="short" alt={title} />
      )}
      <VideoPolicyThumbnailOverlay policy={policy} />

      {/* Scrim Overlay */}
      <div className="absolute inset-0 bg-gradient-to-t from-black/80 via-black/20 to-transparent transition-opacity duration-300" />

      {/* Hover Play Icon */}
      <div className="absolute inset-0 flex items-center justify-center opacity-0 transition-opacity duration-200 group-hover:opacity-100">
        <span className="flex h-12 w-12 items-center justify-center rounded-full bg-[var(--amanah-scrim-strong)] text-[var(--amanah-on-media)] shadow-[var(--amanah-shadow-2)] backdrop-blur-sm">
          <Play className="h-6 w-6 translate-x-0.5 fill-current" />
        </span>
      </div>

      {/* Duration Badge */}
      {duration !== undefined && (
        <div className="absolute start-2 top-2">
          <AmanahBadge
            variant="neutral"
            className="bg-[var(--amanah-scrim-strong)] text-[10px] text-[var(--amanah-on-media)]">
            {duration}
          </AmanahBadge>
        </div>
      )}

      {action && <div className="absolute end-2 top-2 z-20">{action}</div>}

      {/* Bottom Info */}
      <div className="absolute inset-x-0 bottom-0 p-3.5 text-[var(--amanah-on-media)]">
        <AmanahTypography
          variant="label"
          className="line-clamp-2 font-medium leading-snug text-[var(--amanah-on-media)] drop-shadow-sm">
          {title}
        </AmanahTypography>
        {views !== undefined && (
          <p className="text-[var(--amanah-on-media)]/80 mt-1 text-[11px] font-normal">
            {typeof views === 'number' ? `${views.toLocaleString()} views` : views}
          </p>
        )}
      </div>
    </div>
  );
}
