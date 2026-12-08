'use client';

import React from 'react';
import { BadgeCheck, UserPlus } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahImage } from '../amanah-media/AmanahImage';

/**
 * Figma: the channel tile on the Channels page (`Group 3026`, dark 239:7134).
 *
 * Geometry is LITERAL, read from the file metadata:
 *
 *   card              333.67 x 351     3 columns, 24px gap (same grid as Videos)
 *   image             333.67 x 351 @ 0,0        full bleed behind everything
 *   follow button         40 x 40  @ 24,24      icon 24x24, centred ((40-24)/2 = 8)
 *   text block           285 x 72  @ 24,255     -> 24px inset on every side
 *     name               99 x 24  @ 0,0         24px line box
 *     handle             81 x 20  @ 0,24        20px line box, directly under
 *     verified           24 x 24  @ 261,10      right edge 261+24 = 285, flush right
 *     bio               284 x 20  @ 0,52        8px below the 44px name block
 *
 *   351 - (255 + 72) = 24  ✓ bottom inset matches the top and sides
 *   72 = 24 + 20 + 8 + 20  ✓
 *
 * [approx] The scrim behind the text and the corner radius are not carried by
 * the metadata; they are read off an exported screen.
 */
export interface AmanahChannelCardProps extends React.HTMLAttributes<HTMLElement> {
  name: string;
  handle: string;
  bio?: React.ReactNode;
  cover: string;
  coverAlt?: string;
  verified?: boolean;
  following?: boolean;
  onFollow?: () => void;
  followLabel?: string;
}

export function AmanahChannelCard({
  name,
  handle,
  bio,
  cover,
  coverAlt = '',
  verified = false,
  following = false,
  onFollow,
  followLabel,
  className,
  ...props
}: AmanahChannelCardProps) {
  return (
    <article
      {...props}
      className={cn(
        'relative aspect-[333.67/351] w-full overflow-hidden rounded-[var(--amanah-radius-media)]',
        'bg-[var(--amanah-media-placeholder)]',
        className,
      )}>
      <AmanahImage
        src={cover}
        alt={coverAlt || `${name} cover`}
        variant="cover"
        className="absolute inset-0 h-full w-full object-cover"
      />

      {/* [approx] scrim so the text stays legible over any photograph */}
      <div aria-hidden className="absolute inset-x-0 bottom-0 h-1/2 bg-gradient-to-t from-black/70 to-transparent" />

      {/* 40x40 at 24,24 — top-start so it mirrors correctly in RTL */}
      <button
        type="button"
        onClick={onFollow}
        aria-pressed={following}
        aria-label={followLabel ?? (following ? `Unfollow ${name}` : `Follow ${name}`)}
        className={cn(
          'absolute start-6 top-6 inline-flex h-10 w-10 items-center justify-center rounded-full',
          'bg-[var(--amanah-overlay)] text-[var(--amanah-on-media)] backdrop-blur-sm transition-colors',
          'hover:bg-[var(--amanah-scrim-strong)] focus-visible:outline-none focus-visible:ring-2',
          'focus-visible:ring-[var(--amanah-primary)]',
          following && 'bg-[var(--amanah-primary)]',
        )}>
        <UserPlus className="h-6 w-6" />
      </button>

      {/* Text block: 24px inset on every side. */}
      <div className="absolute inset-x-6 bottom-6">
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <p className="truncate text-xl font-semibold leading-6 text-[var(--amanah-on-media)]">{name}</p>
            <p className="text-[var(--amanah-on-media)]/70 truncate text-sm leading-5">@{handle}</p>
          </div>
          {verified && (
            // 24x24, flush with the right edge of the 285px text block
            <BadgeCheck
              aria-label="Verified"
              className="h-6 w-6 shrink-0 fill-[var(--amanah-secondary)] text-[var(--amanah-on-media)]"
            />
          )}
        </div>
        {bio && (
          // 8px under the name/handle pair, 20px line box
          <p className="mt-2 truncate text-xs leading-5 text-[var(--amanah-on-media)]">{bio}</p>
        )}
      </div>
    </article>
  );
}
