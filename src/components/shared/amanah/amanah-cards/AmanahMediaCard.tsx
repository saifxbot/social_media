'use client';

import React from 'react';
import { cn } from '@/lib/cn';
import { AmanahSkeleton } from '../AmanahPrimitives';
import { AmanahEngagementBar, type AmanahEngagementAction } from './AmanahEngagementBar';
import { AmanahImage } from '../amanah-media/AmanahImage';

/**
 * Figma: the My Channel card family. One component, three variants, because the
 * three cards share an identical body rhythm and an identical engagement bar —
 * only the media block and the line counts differ.
 *
 * All measurements below are LITERAL, taken from the file metadata.
 *
 * ── video (My Channel > Videos, dark 239:8805) ────────────────────────────
 *   cell        333.67 x 424      grid: 3 cols, 24px col gap, 40px row gap
 *   thumbnail        334 x 200    @ 0,0
 *   body             334 x 208    @ 0,216      -> 16px under the thumbnail
 *     title          320 x 48     @ 0,0        -> 2 lines x 24
 *     description    320 x 72     @ 0,64       -> 3 lines x 24, 16px gap
 *     engagement     148 x 20     @ 0,152      -> 16px gap
 *     date row       320 x 20     @ 0,188      -> 16px gap; Author 88x20 @ x=10
 *   424 = 200 + 16 + 208, and 208 = 48+16+72+16+20+16+20  ✓
 *
 * ── short (My Channel > Shorts, dark 239:9214) ────────────────────────────
 *   cell             190 x 442    grid: 5 cols, 24px col gap
 *   thumbnail        190 x 306    @ 0,0
 *   body             190 x 120    @ 0,322      -> 16px under the thumbnail
 *     title          190 x 84     @ 0,0        -> 3 lines x 28
 *     engagement     148 x 20     @ 0,100      -> 16px gap
 *   442 = 306 + 16 + 120, and 120 = 84 + 16 + 20  ✓   (no date row)
 *
 * ── post (My Channel > Post, dark 239:9684) ───────────────────────────────
 *   block           1049 x 148    full width, no media
 *     title         1049 x 24     @ 0,0        -> 1 line x 24
 *     description   1049 x 36     @ 0,40       -> 2 lines x 18, 16px gap
 *     engagement     148 x 20     @ 0,92       -> 16px gap
 *     date row      1049 x 20     @ 0,128      -> 16px gap
 *   148 = 24+16+36+16+20+16+20  ✓
 *
 * Every gap in every variant is 16px. Corner radius is the one value the
 * metadata does not carry — see --amanah-radius-media, marked [approx].
 */
export type AmanahMediaCardVariant = 'video' | 'short' | 'post';

// `title` is widened to ReactNode, so the string-typed HTML attribute is omitted.
export interface AmanahMediaCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  variant?: AmanahMediaCardVariant;
  title: React.ReactNode;
  description?: React.ReactNode;
  /** Shown as `| date |`, matching the design's literal pipe separators. */
  date?: React.ReactNode;
  thumbnail?: string;
  thumbnailAlt?: string;
  /** Bottom-right chip over the media, e.g. "20:25". */
  duration?: React.ReactNode;
  like?: AmanahEngagementAction;
  comment?: AmanahEngagementAction;
  repost?: AmanahEngagementAction;
  liked?: boolean;
  loading?: boolean;
  onOpen?: () => void;
}

const media: Record<Exclude<AmanahMediaCardVariant, 'post'>, string> = {
  video: 'aspect-[334/200]',
  short: 'aspect-[190/306]',
};

// Line box and clamp per variant, straight from the measured text heights.
const titleType: Record<AmanahMediaCardVariant, string> = {
  video: 'text-base leading-6 line-clamp-2', // 320x48  = 2 x 24
  short: 'text-base leading-7 line-clamp-3', // 190x84  = 3 x 28
  post: 'text-base leading-6 line-clamp-1', // 1049x24 = 1 x 24
};

const descType: Record<AmanahMediaCardVariant, string> = {
  video: 'text-sm leading-6 line-clamp-3', // 320x72  = 3 x 24
  short: 'text-sm leading-6 line-clamp-2', // shorts carry no description in the design
  post: 'text-sm leading-[18px] line-clamp-2', // 1049x36 = 2 x 18
};

export function AmanahMediaCard({
  variant = 'video',
  title,
  description,
  date,
  thumbnail,
  thumbnailAlt = '',
  duration,
  like,
  comment,
  repost,
  liked = false,
  loading = false,
  onOpen,
  className,
  ...props
}: AmanahMediaCardProps) {
  const hasMedia = variant !== 'post';
  // The design gives Shorts no description and no date row.
  const showDescription = Boolean(description) && variant !== 'short';
  const showDate = Boolean(date) && variant !== 'short';
  const hasEngagement = Boolean(like || comment || repost);

  return (
    <article {...props} className={cn('amanah-media-card flex w-full flex-col text-[var(--amanah-text)]', className)}>
      {hasMedia && (
        <div
          className={cn(
            'relative w-full overflow-hidden rounded-[var(--amanah-radius-media)]',
            'bg-[var(--amanah-media-placeholder)]',
            media[variant as Exclude<AmanahMediaCardVariant, 'post'>],
            onOpen && 'cursor-pointer',
          )}
          onClick={onOpen}>
          {loading ? (
            <AmanahSkeleton className="h-full w-full rounded-none" />
          ) : (
            <AmanahImage
              src={thumbnail}
              alt={thumbnailAlt}
              variant={variant === 'short' ? 'short' : 'video'}
              className="h-full w-full object-cover"
            />
          )}
          {duration && !loading && (
            <span className="absolute bottom-2 end-2 rounded-[var(--amanah-radius-xs)] bg-[var(--amanah-scrim-strong)] px-1.5 py-0.5 text-[11px] leading-4 text-[var(--amanah-on-media)]">
              {duration}
            </span>
          )}
        </div>
      )}

      {/* 16px below the media, then a 16px rhythm between every row. */}
      <div className={cn('flex flex-col gap-4', hasMedia && 'mt-4')}>
        {loading ? (
          <>
            <AmanahSkeleton className="h-6 w-4/5" />
            <AmanahSkeleton className="h-4 w-full" />
          </>
        ) : (
          <>
            <h3 className={cn('font-medium', titleType[variant])}>{title}</h3>
            {showDescription && (
              <p className={cn('text-[var(--amanah-text-muted)]', descType[variant])}>{description}</p>
            )}
            {hasEngagement && <AmanahEngagementBar like={like} comment={comment} repost={repost} liked={liked} />}
            {showDate && (
              // Author 88x20 sits at x=10 inside the 20px row; the design writes
              // the date wrapped in literal pipe characters.
              <p className="h-5 ps-2.5 text-xs leading-5 text-[var(--amanah-text-muted)]">
                <span aria-hidden>| </span>
                {date}
                <span aria-hidden> |</span>
              </p>
            )}
          </>
        )}
      </div>
    </article>
  );
}
