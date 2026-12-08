'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

export type AmanahImageVariant = 'media' | 'video' | 'short' | 'cover' | 'avatar';

export interface AmanahImageProps extends Omit<React.ImgHTMLAttributes<HTMLImageElement>, 'src' | 'onError'> {
  src?: string | null;
  variant?: AmanahImageVariant;
  fallbackClassName?: string;
  onError?: React.ReactEventHandler<HTMLImageElement>;
}

/** Validates poster URLs before handing them to a native video element. */
export function useAmanahPoster(src?: string | null) {
  const [safeSrc, setSafeSrc] = useState<string | undefined>();

  useEffect(() => {
    let active = true;
    setSafeSrc(undefined);
    if (!src)
      return () => {
        active = false;
      };

    const image = new window.Image();
    image.onload = () => {
      if (active) setSafeSrc(src);
    };
    image.onerror = () => {
      if (active) setSafeSrc(undefined);
    };
    image.src = src;
    return () => {
      active = false;
    };
  }, [src]);

  return safeSrc;
}

const variantClasses: Record<AmanahImageVariant, string> = {
  media: 'from-[var(--amanah-primary-hover-soft)] via-[var(--amanah-primary-soft)] to-[var(--amanah-surface-muted)]',
  video: 'from-[var(--amanah-primary-soft)] via-[var(--amanah-surface-muted)] to-[var(--amanah-surface)]',
  short: 'from-[var(--amanah-primary-hover-soft)] via-[var(--amanah-primary-soft)] to-[var(--amanah-surface-raised)]',
  cover: 'from-[var(--amanah-primary-soft)] via-[var(--amanah-surface-raised)] to-[var(--amanah-surface-muted)]',
  avatar: 'from-[var(--amanah-primary-soft)] to-[var(--amanah-surface-raised)]',
};

/** A self-contained brand mark so the fallback never depends on another image request. */
function AmanahMark({ compact }: { compact: boolean }) {
  return (
    <div className="flex items-center gap-2.5 text-[var(--amanah-primary)]" aria-hidden="true">
      <svg
        viewBox="0 0 88 87"
        className={cn('drop-shadow-sm', compact ? 'h-8 w-8' : 'h-12 w-12 sm:h-14 sm:w-14')}
        fill="none">
        <path
          d="M36.6 48.2h29.5M5 77.6l50.6-47.1M17.7 38.3 47.2 10.9c8.1-7.6 21.3-7.6 29.5 0 8.1 7.6 8.1 19.9 0 27.5L47.2 65.8l-27.4-2-2.1-25.5Z"
          stroke="currentColor"
          strokeWidth="3"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
      {!compact && <span className="text-base font-semibold tracking-[0.14em] opacity-80 sm:text-lg">AMANAH</span>}
    </div>
  );
}

export function AmanahImageFallback({
  variant = 'media',
  alt = '',
  className,
}: Pick<AmanahImageProps, 'variant' | 'alt'> & { className?: string }) {
  const compact = variant === 'avatar';

  return (
    <div
      role={alt ? 'img' : undefined}
      aria-label={alt || undefined}
      data-amanah-image-fallback={variant}
      className={cn(
        'relative flex h-full w-full items-center justify-center overflow-hidden bg-gradient-to-br',
        variantClasses[variant],
        className,
      )}>
      {!compact && (
        <div
          aria-hidden="true"
          className="absolute inset-0 opacity-[0.18] [background-image:radial-gradient(circle_at_20%_25%,white_0,transparent_32%),radial-gradient(circle_at_82%_78%,var(--amanah-primary)_0,transparent_28%)]"
        />
      )}
      <div
        className={cn(
          'relative',
          !compact && 'rounded-2xl bg-white/35 px-5 py-3 shadow-sm backdrop-blur-[2px] dark:bg-white/5',
        )}>
        <AmanahMark compact={compact} />
      </div>
    </div>
  );
}

/**
 * Safe replacement for img. Empty and failed URLs render the same branded
 * fallback, preventing browsers from exposing a broken-image icon or alt text.
 */
export function AmanahImage({
  src,
  alt = '',
  variant = 'media',
  className,
  fallbackClassName,
  onError,
  ...props
}: AmanahImageProps) {
  const [failed, setFailed] = useState(!src);

  useEffect(() => {
    setFailed(!src);
  }, [src]);

  const handleError = useCallback(
    (event: React.SyntheticEvent<HTMLImageElement>) => {
      setFailed(true);
      onError?.(event);
    },
    [onError],
  );

  if (failed || !src) {
    return <AmanahImageFallback variant={variant} alt={alt} className={cn(className, fallbackClassName)} />;
  }

  return (
    <img
      {...props}
      src={src}
      alt=""
      aria-label={alt || undefined}
      className={cn('text-transparent', className)}
      onError={handleError}
    />
  );
}
