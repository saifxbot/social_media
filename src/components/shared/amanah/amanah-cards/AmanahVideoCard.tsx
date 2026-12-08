import React from 'react';
import { Play } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahAvatar, AmanahBadge, AmanahIcon, AmanahSkeleton, AmanahTypography } from '../AmanahPrimitives';
import { AmanahCard } from './AmanahCard';
import { AmanahImage, AmanahImageFallback } from '../amanah-media/AmanahImage';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

export interface AmanahVideoCardProps extends React.HTMLAttributes<HTMLDivElement> {
  thumbnail?: string;
  videoUrl?: string | null;
  alt?: string;
  title?: string;
  media?: React.ReactNode;
  duration?: string;
  authorName?: string;
  authorAvatar?: string | null;
  metadata?: string;
  action?: React.ReactNode;
  onOpen?: () => void;
  loading?: boolean;
  disabled?: boolean;
  aspectRatio?: 'video' | 'square';
  /** Admin-set age restriction / sensitive flags: blurs and labels the thumbnail. */
  policy?: Partial<VideoPolicy>;
}
export function AmanahVideoCard({
  thumbnail,
  videoUrl,
  alt = '',
  title,
  media,
  duration,
  authorName,
  authorAvatar,
  metadata,
  action,
  onOpen,
  loading = false,
  disabled = false,
  aspectRatio = 'video',
  policy,
  className,
  ...props
}: AmanahVideoCardProps) {
  let renderedMedia: React.ReactNode = null;
  if (loading) {
    renderedMedia = <AmanahSkeleton className="h-full w-full rounded-none" />;
  } else if (media) {
    renderedMedia = media;
  } else if (thumbnail) {
    renderedMedia = <AmanahImage src={thumbnail} alt={alt} variant="video" className="h-full w-full object-cover" />;
  } else if (videoUrl) {
    renderedMedia = (
      <video src={`${videoUrl}#t=0.1`} muted playsInline preload="metadata" className="h-full w-full object-cover" />
    );
  } else {
    renderedMedia = <AmanahImageFallback variant="video" alt={alt} />;
  }

  return (
    <AmanahCard
      {...props}
      variant="interactive"
      onClick={onOpen}
      onKeyDown={(event) => {
        props.onKeyDown?.(event);
        if (!event.defaultPrevented && onOpen && (event.key === 'Enter' || event.key === ' ')) {
          event.preventDefault();
          onOpen();
        }
      }}
      role={onOpen ? 'button' : props.role}
      tabIndex={onOpen ? 0 : props.tabIndex}
      aria-disabled={disabled || undefined}
      className={cn(disabled && 'pointer-events-none opacity-50', className)}>
      <div
        className={cn(
          'relative overflow-hidden bg-[var(--amanah-media-placeholder)]',
          !media && (aspectRatio === 'square' ? 'aspect-square' : 'aspect-video'),
        )}>
        {renderedMedia}
        {!loading && <VideoPolicyThumbnailOverlay policy={policy} />}
        {!loading && !media && (
          <span className="absolute inset-0 flex items-center justify-center">
            <span className="flex h-10 w-10 items-center justify-center rounded-full bg-[var(--amanah-scrim-strong)] text-[var(--amanah-on-media)] shadow-[var(--amanah-shadow-1)] backdrop-blur-sm">
              <AmanahIcon size={20}>
                <Play className="fill-current" />
              </AmanahIcon>
            </span>
          </span>
        )}
        {duration && (
          <AmanahBadge
            variant="neutral"
            className="absolute bottom-2 end-2 bg-[var(--amanah-scrim-strong)] text-[var(--amanah-on-media)]">
            {duration}
          </AmanahBadge>
        )}
      </div>
      {(title || authorName || metadata || action) && (
        <div className="flex min-w-0 items-start gap-3 p-3 sm:p-4">
          {authorName && (
            <div className="shrink-0">
              <AmanahAvatar name={authorName} src={authorAvatar} size="small" />
            </div>
          )}
          <div className="min-w-0 flex-1 overflow-hidden">
            {title && (
              <AmanahTypography variant="title" className="line-clamp-2 break-words">
                {title}
              </AmanahTypography>
            )}
            {metadata && (
              <AmanahTypography variant="metadata" muted className="mt-1 truncate">
                {metadata}
              </AmanahTypography>
            )}
          </div>
          {action ? <div className="shrink-0">{action}</div> : null}
        </div>
      )}
    </AmanahCard>
  );
}
