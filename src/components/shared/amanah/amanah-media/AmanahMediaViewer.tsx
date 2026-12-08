'use client';

import React, { useCallback, useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { usePreventScroll } from 'react-aria';
import { Play, X } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahEngagementBar, type AmanahEngagementAction } from '../amanah-cards/AmanahEngagementBar';
import { AmanahImage } from './AmanahImage';
import { VideoPolicyGate } from '@/components/videos/VideoPolicyGate';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';
import { useSession } from 'next-auth/react';
import { useQualifiedViewTracking } from '@/hooks/useQualifiedViewTracking';
import { CONTENT_SOURCE } from '@/lib/analytics-events';

/**
 * Figma: the video / reel detail overlay opened from the Discover grid.
 *
 * Reading of the design, top to bottom on the right panel:
 *   1. engagement bar   — the SAME bar as the channel cards, so it is reused
 *                         rather than rebuilt (13 heart / 3 comment / 0 repost)
 *   2. title            — two lines, semibold
 *   3. date             — wrapped in literal pipes, muted
 *   4. divider
 *   5. comment list     — avatar + author name, body underneath
 *
 * Layout: media fills the left, the detail panel is a fixed-width column on the
 * right, portaled to document.body at z-[100] so it stays above all root widgets.
 */
export interface AmanahMediaViewerProps extends Omit<React.HTMLAttributes<HTMLDivElement>, 'title'> {
  open: boolean;
  onClose: () => void;
  title: React.ReactNode;
  date?: React.ReactNode;
  src: string;
  alt?: string;
  /** Renders the play affordance over the media. */
  isVideo?: boolean;
  contentId?: string | number;
  videoId?: number | null;
  creatorId?: string | null;
  /** Admin-set age restriction / sensitive blur, applied in front of the video. */
  videoPolicy?: Partial<VideoPolicy>;
  /** Shown blurred behind the video policy overlay. */
  poster?: string | null;
  onPlay?: () => void;
  like?: AmanahEngagementAction;
  comment?: AmanahEngagementAction;
  repost?: AmanahEngagementAction;
  liked?: boolean;
  /** Comment rows — compose with AmanahCommentRow. */
  children?: React.ReactNode;
  label?: string;
}

export function AmanahMediaViewer({
  open,
  onClose,
  title,
  date,
  src,
  alt = '',
  isVideo = true,
  contentId,
  videoId,
  creatorId,
  videoPolicy,
  poster,
  onPlay,
  like,
  comment,
  repost,
  liked = false,
  children,
  label = 'Media detail',
  className,
  ...props
}: AmanahMediaViewerProps) {
  const [mounted, setMounted] = useState(false);
  const panelRef = useRef<HTMLDivElement>(null);
  const videoRef = useRef<HTMLVideoElement>(null);
  const { data: session } = useSession();
  useQualifiedViewTracking({
    videoRef,
    contentId: isVideo && open ? contentId : undefined,
    videoId: isVideo && open ? videoId : undefined,
    userId: session?.user?.id,
    creatorId,
    contentSource: CONTENT_SOURCE.DISCOVER_PAGE,
  });

  useEffect(() => {
    setMounted(true);
  }, []);

  usePreventScroll({ isDisabled: !open });

  const handleKeyDown = useCallback(
    (event: KeyboardEvent) => {
      if (event.key === 'Escape') onClose();
    },
    [onClose],
  );

  useEffect(() => {
    if (!open) return undefined;
    document.addEventListener('keydown', handleKeyDown);
    document.body.setAttribute('data-media-viewer-open', 'true');
    panelRef.current?.focus();
    return () => {
      document.removeEventListener('keydown', handleKeyDown);
      document.body.removeAttribute('data-media-viewer-open');
    };
  }, [open, handleKeyDown]);

  if (!open || !mounted) return null;

  return createPortal(
    <div
      {...props}
      className={cn(
        'amanah-media-viewer fixed inset-0 z-[100] flex items-center justify-center p-3 sm:p-5',
        'backdrop-blur-xs bg-[var(--amanah-scrim-strong)]',
        className,
      )}>
      <button
        type="button"
        onClick={onClose}
        aria-label="Close media viewer"
        className="absolute inset-0 cursor-default focus-visible:outline-none"
      />
      <div
        ref={panelRef}
        role="dialog"
        aria-modal="true"
        aria-label={label}
        tabIndex={-1}
        className={cn(
          'relative z-10 flex h-[88vh] max-h-[90vh] w-full max-w-5xl flex-col overflow-hidden outline-none lg:max-w-6xl',
          'rounded-[var(--amanah-radius-media)] bg-[var(--amanah-bg)] shadow-2xl md:flex-row',
        )}>
        {/* Media */}
        <div className="relative flex min-w-0 flex-1 items-center justify-center bg-black">
          {isVideo ? (
            <VideoPolicyGate
              policy={videoPolicy ?? {}}
              thumbnail={poster}
              className="aspect-auto h-full max-h-[70vh] rounded-none md:max-h-full">
              {/* eslint-disable-next-line jsx-a11y/media-has-caption */}
              <video
                ref={videoRef}
                src={src}
                aria-label={alt}
                controls
                autoPlay
                playsInline
                className="h-full max-h-[70vh] w-full bg-black object-contain md:max-h-full"
              />
            </VideoPolicyGate>
          ) : (
            <AmanahImage src={src} alt={alt} className="h-full max-h-[70vh] w-full object-contain md:max-h-full" />
          )}
          {isVideo && onPlay && (
            <button
              type="button"
              onClick={onPlay}
              aria-label="Play"
              className="absolute inset-0 flex items-center justify-center focus-visible:outline-none">
              <span className="inline-flex h-20 w-20 items-center justify-center text-[var(--amanah-on-media)] transition-transform hover:scale-105">
                <Play className="h-14 w-14 fill-current" />
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close media viewer"
            className="absolute end-3 top-3 z-10 inline-flex h-9 w-9 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]">
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Detail panel — wide, structured 380px-420px column */}
        <div className="flex h-full w-full shrink-0 flex-col overflow-hidden border-t border-[var(--amanah-border)] bg-[var(--amanah-bg)] md:w-[380px] md:border-l md:border-t-0 lg:w-[420px]">
          {/* Header area with Engagement Bar, Title, Date */}
          <div className="shrink-0 space-y-2 border-b border-[var(--amanah-border)] p-4 sm:p-5">
            <AmanahEngagementBar like={like} comment={comment} repost={repost} liked={liked} />

            <h2 className="line-clamp-2 text-base font-semibold leading-snug text-[var(--amanah-text)]">{title}</h2>

            {date && <p className="text-xs text-[var(--amanah-text-muted)]">{date}</p>}
          </div>

          {/* Scrollable comments and content */}
          {children && <div className="flex min-h-0 flex-1 flex-col overflow-hidden p-3 sm:p-4">{children}</div>}
        </div>
      </div>
    </div>,
    document.body,
  );
}
