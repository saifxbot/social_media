'use client';

import React from 'react';
import { Image as ImageIcon } from 'lucide-react';
import { cn } from '@/lib/cn';
import { AmanahSkeleton } from '../AmanahPrimitives';
import { AmanahImage, AmanahImageFallback } from '../amanah-media/AmanahImage';
import { VideoPolicyThumbnailOverlay } from '@/components/videos/VideoPolicyThumbnailOverlay';
import type { VideoPolicy } from '@/lib/moderation/videoPolicy';

/**
 * The exact camcorder glyph the design uses for the video type badge, supplied
 * from Figma rather than approximated with an icon-library equivalent.
 * `stroke` is currentColor so it takes its colour from the surrounding token.
 */
export function AmanahVideoTypeIcon({ className, ...props }: React.SVGProps<SVGSVGElement>) {
  return (
    <svg
      width="24"
      height="24"
      viewBox="0 0 24 24"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden
      className={className}
      {...props}>
      <path
        d="M12 5.32034H6.09501C5.62223 5.32034 5.1541 5.41359 4.71741 5.59475C4.28072 5.77592 3.88406 6.04144 3.55013 6.37611C3.2162 6.71079 2.95156 7.10804 2.77136 7.54513C2.59117 7.98222 2.49896 8.45056 2.50001 8.92334V15.0853C2.50001 16.0388 2.87877 16.9532 3.55296 17.6274C3.88679 17.9612 4.2831 18.226 4.71926 18.4067C5.15543 18.5873 5.62291 18.6803 6.09501 18.6803H12C12.9535 18.6803 13.8679 18.3016 14.5421 17.6274C15.2163 16.9532 15.595 16.0388 15.595 15.0853V8.92434C15.5965 8.45136 15.5045 7.98274 15.3245 7.54536C15.1445 7.10798 14.8799 6.71044 14.5459 6.37553C14.2119 6.04061 13.8151 5.77492 13.3782 5.59367C12.9413 5.41243 12.473 5.3192 12 5.31934M21.5 9.43834V14.5733C21.5 14.8233 21.429 15.0693 21.295 15.2813C21.1593 15.494 20.9671 15.6647 20.74 15.7743C20.5144 15.8873 20.2603 15.9304 20.01 15.8983C19.7633 15.8688 19.5293 15.7727 19.333 15.6203L16.108 13.0323C15.9531 12.9049 15.8279 12.7452 15.741 12.5643C15.6541 12.3835 15.6077 12.1859 15.605 11.9853C15.605 11.7853 15.65 11.5883 15.738 11.4103C15.83 11.2423 15.956 11.0953 16.108 10.9783L19.333 8.41134C19.5293 8.25838 19.7638 8.16223 20.011 8.13334C20.261 8.10134 20.515 8.14434 20.74 8.25634C20.9637 8.36368 21.1532 8.53102 21.2874 8.73972C21.4216 8.94842 21.4952 9.19027 21.5 9.43834Z"
        stroke="currentColor"
        strokeWidth="1.5"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

/**
 * Figma: the Discover browse grid tile (dark 239:6116).
 *
 * Geometry is LITERAL:
 *   tile   230 x 230   square
 *   grid   3 columns at x = 0 / 254 / 508  ->  24px gap, the same gap the
 *          Videos, Shorts and Channels grids use
 *
 * [approx] The type badge — a video or image glyph in the top-trailing corner —
 * is not a child of the tile in the metadata, so its inset and treatment are
 * read off an exported screen rather than the file.
 *
 * The badge marks what the tile contains, so it is decorative only when a text
 * label already says so; otherwise it carries an accessible name.
 */
export type AmanahMediaTileType = 'video' | 'image';

export interface AmanahMediaTileProps extends React.HTMLAttributes<HTMLDivElement> {
  src?: string;
  alt: string;
  type?: AmanahMediaTileType;
  loading?: boolean;
  onOpen?: () => void;
  videoSrc?: string;
  poster?: string;
  preload?: React.VideoHTMLAttributes<HTMLVideoElement>['preload'];
  aspectRatio?: React.CSSProperties['aspectRatio'];
  mediaClassName?: string;
  showTypeBadge?: boolean;
  emptyFallback?: React.ReactNode;
  /** Admin-set age restriction / sensitive flags: blurs and labels the media. */
  policy?: Partial<VideoPolicy>;
}

export function AmanahMediaTile({
  src,
  alt,
  type = 'image',
  loading = false,
  onOpen,
  videoSrc,
  poster,
  preload = 'metadata',
  aspectRatio = '1/1',
  mediaClassName,
  showTypeBadge = true,
  emptyFallback,
  policy,
  children,
  className,
  style,
  ...props
}: AmanahMediaTileProps) {
  const Glyph = type === 'video' ? AmanahVideoTypeIcon : ImageIcon;
  const Wrapper = onOpen ? 'button' : 'div';

  return (
    <div
      {...props}
      className={cn(
        'relative aspect-square w-full overflow-hidden rounded-[var(--amanah-radius-media)]',
        'bg-[var(--amanah-media-placeholder)]',
        className,
      )}
      style={{ aspectRatio, ...style }}>
      <Wrapper
        {...(onOpen ? { type: 'button' as const, onClick: onOpen, 'aria-label': alt } : {})}
        className={cn(
          'block h-full w-full',
          onOpen &&
            'cursor-pointer focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-[var(--amanah-primary)]',
        )}>
        {loading ? (
          <AmanahSkeleton className="h-full w-full rounded-none" />
        ) : videoSrc ? (
          <video
            src={videoSrc}
            poster={poster}
            muted
            playsInline
            preload={preload}
            className={cn('h-full w-full object-cover', mediaClassName)}
          />
        ) : src ? (
          <AmanahImage
            src={src}
            alt={alt}
            variant={type === 'video' ? 'video' : 'media'}
            className={cn('h-full w-full object-cover', mediaClassName)}
          />
        ) : (
          emptyFallback ?? <AmanahImageFallback variant={type === 'video' ? 'video' : 'media'} alt={alt} />
        )}
      </Wrapper>
      {!loading && <VideoPolicyThumbnailOverlay policy={policy} />}

      {!loading && showTypeBadge && (src || videoSrc) && (
        <span
          role="img"
          aria-label={type === 'video' ? 'Video' : 'Image'}
          className="pointer-events-none absolute end-3 top-3 inline-flex h-6 w-6 items-center justify-center text-[var(--amanah-on-media)] drop-shadow">
          <Glyph className="h-full w-full" />
        </span>
      )}

      {!loading && children}
    </div>
  );
}
