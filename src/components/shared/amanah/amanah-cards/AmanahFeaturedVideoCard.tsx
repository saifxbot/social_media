'use client';

import React from 'react';
import { Play, SkipForward, Volume2 } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahEngagementBar, type AmanahEngagementAction } from './AmanahEngagementBar';
import { AmanahImage } from '../amanah-media/AmanahImage';

/**
 * Figma: the "Latest Video" card on My Channel (`Group 3030`, dark 239:8871).
 *
 * Geometry is LITERAL, read from the file metadata. Coordinates below are
 * relative to the card, whose own origin is y=320:
 *
 *   card              1049 x 349
 *   video              488 x 253 @ 24,72     -> 24px left inset, 24px above the
 *                                               card's bottom edge (72+253=325)
 *   timeline           488 x 3   @ 24,274    overlaid near the video's bottom
 *   controls         140.7 x 16  @ 40,293
 *     play / next / sound  16x16 at x = 0 / 32 / 64  -> 16px apart
 *     time                45x12  @ 95.7,2
 *   text column        438 x 250 @ 536,72    -> 536-(24+488) = 24px from the video
 *     title            438 x 48  @ 0,0       2 lines x 24
 *     description      438 x 90  @ 0,64      5 lines x 18, 16px below the title
 *     engagement       148 x 20  @ 0,178     24px below the description block
 *
 * The engagement bar is the same component every other card uses.
 *
 * [approx] Corner radius, the control bar's scrim and the card's own fill are
 * not carried by the metadata and are read off an exported screen. The fill is
 * matched against the DARK export, where it reads as the slate --amanah-surface;
 * the light counterpart has not been seen, so light mode may need revisiting.
 */
export interface AmanahFeaturedVideoCardProps extends Omit<React.HTMLAttributes<HTMLElement>, 'title'> {
  /** Section label above the card, e.g. "Latest Video". */
  heading?: React.ReactNode;
  title: React.ReactNode;
  description?: React.ReactNode;
  date?: React.ReactNode;
  thumbnail: string;
  thumbnailAlt?: string;
  /** e.g. "5:07 / 15:28" */
  time?: React.ReactNode;
  /** 0–1, drives the played portion of the timeline. */
  progress?: number;
  /** 0–1, drives the buffered portion. */
  buffered?: number;
  like?: AmanahEngagementAction;
  comment?: AmanahEngagementAction;
  repost?: AmanahEngagementAction;
  liked?: boolean;
  onPlay?: () => void;
  onNext?: () => void;
  onMute?: () => void;
}

export function AmanahFeaturedVideoCard({
  heading,
  title,
  description,
  date,
  thumbnail,
  thumbnailAlt = '',
  time,
  progress = 0,
  buffered = 0,
  like,
  comment,
  repost,
  liked = false,
  onPlay,
  onNext,
  onMute,
  className,
  ...props
}: AmanahFeaturedVideoCardProps) {
  const clamp = (n: number) => Math.min(100, Math.max(0, n * 100));

  return (
    <section
      {...props}
      className={cn(
        'w-full rounded-[var(--amanah-radius-media)] bg-[var(--amanah-surface)] p-6',
        'text-[var(--amanah-text)]',
        className,
      )}>
      {heading && <p className="mb-4 text-sm leading-5 text-[var(--amanah-text)]">{heading}</p>}

      {/*
        The design splits the card 488 : 438 with a 24px gutter, i.e. close to
        half and half. A fixed 488px player would let the text column swallow
        every extra pixel on a wider container and collapse the title onto one
        line, so the split is expressed as fr units and holds at any width.
      */}
      <div className="flex flex-col gap-6 md:grid md:grid-cols-[488fr_438fr]">
        {/* Player — 488x253 in the design. */}
        <div className="relative aspect-[488/253] w-full overflow-hidden rounded-[var(--amanah-radius-media)] bg-[var(--amanah-media-placeholder)]">
          <AmanahImage src={thumbnail} alt={thumbnailAlt} variant="video" className="h-full w-full object-cover" />

          {/* timeline: 488x3, three stacked segments */}
          <div className="bg-[var(--amanah-on-media)]/30 absolute inset-x-0 bottom-8 h-[3px]">
            <div className="bg-[var(--amanah-on-media)]/50 h-full" style={{ width: `${clamp(buffered)}%` }} />
            <div
              className="absolute inset-y-0 start-0 bg-[var(--amanah-primary)]"
              style={{ width: `${clamp(progress)}%` }}
            />
          </div>

          {/* controls: 16x16 glyphs, 16px apart, then the time label */}
          <div className="absolute inset-x-4 bottom-2 flex items-center gap-4 text-[var(--amanah-on-media)]">
            <button type="button" onClick={onPlay} aria-label="Play" className="inline-flex h-4 w-4">
              <Play className="h-full w-full fill-current" />
            </button>
            <button type="button" onClick={onNext} aria-label="Next" className="inline-flex h-4 w-4">
              <SkipForward className="h-full w-full fill-current" />
            </button>
            <button type="button" onClick={onMute} aria-label="Mute" className="inline-flex h-4 w-4">
              <Volume2 className="h-full w-full" />
            </button>
            {time && <span className="text-[10px] leading-3">{time}</span>}
          </div>
        </div>

        {/* Text column — 438 wide in the design. */}
        <div className="flex min-w-0 flex-col">
          <h3 className="line-clamp-2 text-base font-medium leading-6">{title}</h3>
          {description && (
            // 16px below the title; 5 lines at an 18px line box.
            <p className="mt-4 line-clamp-5 text-sm leading-[18px] text-[var(--amanah-text-muted)]">{description}</p>
          )}
          {(like || comment || repost) && (
            // 24px below the description block — wider than the 16px used inside
            // the grid cards, per the design.
            <AmanahEngagementBar className="mt-6" like={like} comment={comment} repost={repost} liked={liked} />
          )}
          {date && (
            <p className="mt-6 h-5 text-xs leading-5 text-[var(--amanah-text-muted)]">
              <span aria-hidden>| </span>
              {date}
              <span aria-hidden> |</span>
            </p>
          )}
        </div>
      </div>
    </section>
  );
}
