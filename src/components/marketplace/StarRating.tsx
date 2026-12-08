'use client';

import { Star } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { cn } from '@/lib/cn';

const SIZE_CLASSES = {
  sm: 'h-3.5 w-3.5',
  md: 'h-4 w-4',
  lg: 'h-6 w-6',
} as const;

/**
 * Read-only star display. `value` may be fractional (a 4.3 average shows four filled
 * stars); the exact number is rendered alongside when `showValue` is set.
 */
export function StarRating({
  value,
  count,
  size = 'md',
  showValue = true,
  className,
}: {
  value: number | null;
  /** How many reviews the average is based on. */
  count?: number;
  size?: keyof typeof SIZE_CLASSES;
  showValue?: boolean;
  className?: string;
}) {
  const t = useTranslations('marketplace');

  if (value === null) {
    return <span className={cn('text-xs text-muted-foreground', className)}>{t('noRatingsYet')}</span>;
  }

  return (
    <span className={cn('flex items-center gap-1', className)}>
      <span className="flex">
        {[1, 2, 3, 4, 5].map((star) => (
          <Star
            key={star}
            className={cn(
              SIZE_CLASSES[size],
              star <= Math.round(value) ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40',
            )}
          />
        ))}
      </span>
      {showValue && (
        <span className="text-xs font-semibold text-foreground">
          {value.toFixed(1)}
          {count !== undefined && <span className="font-normal text-muted-foreground"> ({count})</span>}
        </span>
      )}
    </span>
  );
}

/** The clickable version used inside the review dialog. */
export function StarRatingInput({
  value,
  onChange,
  className,
}: {
  value: number;
  onChange: (stars: number) => void;
  className?: string;
}) {
  const t = useTranslations('marketplace');

  return (
    <div className={cn('flex gap-1', className)} role="radiogroup" aria-label={t('ratingAria')}>
      {[1, 2, 3, 4, 5].map((star) => (
        <button
          key={star}
          type="button"
          role="radio"
          aria-checked={value === star}
          aria-label={t(star === 1 ? 'starAria' : 'starsAria', { count: star })}
          onClick={() => onChange(star)}
          className="rounded transition-transform hover:scale-110 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary">
          <Star
            className={cn('h-8 w-8', star <= value ? 'fill-amber-400 text-amber-400' : 'text-muted-foreground/40')}
          />
        </button>
      ))}
    </div>
  );
}
