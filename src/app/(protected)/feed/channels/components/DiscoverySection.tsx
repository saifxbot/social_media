'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { Carousel, CarouselContent, useCarousel } from '@/components/ui/carousel';
import { cn } from '@/lib/cn';

const CAROUSEL_OPTS = { align: 'start' } as const;

/** Stable keys for placeholder skeleton lists. */
export function skeletonKeys(count: number) {
  return Array.from({ length: count }, (_, i) => `skeleton-${i}`);
}

const CIRCLE_BUTTON_CLASS =
  'flex h-9 w-9 shrink-0 items-center justify-center rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] text-[var(--amanah-text)] shadow-sm transition-colors hover:bg-[var(--amanah-surface-raised)] disabled:cursor-not-allowed disabled:opacity-40';

/** Pill-shaped "see more" link shown beside the section arrows. */
export function SectionMoreLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link
      href={href}
      className="inline-flex h-9 items-center gap-1 whitespace-nowrap rounded-full border border-[var(--amanah-border)] bg-[var(--amanah-surface)] px-4 text-sm font-semibold text-[var(--amanah-text)] shadow-sm transition-colors hover:bg-[var(--amanah-surface-raised)]">
      {children}
      <ChevronRight className="h-4 w-4 rtl:rotate-180" />
    </Link>
  );
}

/** Circular previous/next buttons driving the enclosing carousel. */
function CarouselArrows() {
  const t = useTranslations('channels');
  const { scrollPrev, scrollNext, canScrollPrev, canScrollNext } = useCarousel();
  return (
    <>
      <button
        type="button"
        onClick={scrollPrev}
        disabled={!canScrollPrev}
        aria-label={t('previous')}
        className={CIRCLE_BUTTON_CLASS}>
        <ChevronLeft className="h-4 w-4 rtl:rotate-180" />
      </button>
      <button
        type="button"
        onClick={scrollNext}
        disabled={!canScrollNext}
        aria-label={t('next')}
        className={CIRCLE_BUTTON_CLASS}>
        <ChevronRight className="h-4 w-4 rtl:rotate-180" />
      </button>
    </>
  );
}

/** Title with a subtitle underneath, and actions on the right. */
export function SectionHeading({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
}) {
  return (
    <div className="flex flex-wrap items-center justify-between gap-3">
      <div className="min-w-0">
        <h2 className="text-xl font-bold tracking-tight text-[var(--amanah-text)]">{title}</h2>
        {subtitle && <p className="mt-0.5 text-sm text-[var(--amanah-text-muted)]">{subtitle}</p>}
      </div>
      {actions && <div className="flex shrink-0 items-center gap-2">{actions}</div>}
    </div>
  );
}

/**
 * Section with a heading row whose arrow buttons drive the carousel below it.
 * `leadingActions` render before the arrows (e.g. "Browse More Channels").
 */
export function CarouselSection({
  title,
  subtitle,
  leadingActions,
  children,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  leadingActions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('min-w-0', className)}>
      <Carousel opts={CAROUSEL_OPTS} className="w-full min-w-0 space-y-4">
        <SectionHeading
          title={title}
          subtitle={subtitle}
          actions={
            <>
              {leadingActions}
              <CarouselArrows />
            </>
          }
        />
        <CarouselContent className="-ml-4 pb-2">{children}</CarouselContent>
      </Carousel>
    </section>
  );
}

/** Five-across channel grid (fewer columns on narrow screens), shared by the channel sections. */
export const CHANNEL_GRID_CLASS = 'grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 xl:grid-cols-5';

/** Section with a heading row and a plain grid below it, like a YouTube channel list. */
export function GridSection({
  title,
  subtitle,
  actions,
  children,
  className,
}: {
  title: string;
  subtitle?: ReactNode;
  actions?: ReactNode;
  children: ReactNode;
  className?: string;
}) {
  return (
    <section className={cn('min-w-0 space-y-4', className)}>
      <SectionHeading title={title} subtitle={subtitle} actions={actions} />
      <div className={CHANNEL_GRID_CLASS}>{children}</div>
    </section>
  );
}

export function SectionEmpty({ message }: { message: string }) {
  return (
    <div className="rounded-2xl border border-dashed border-[var(--amanah-border)] py-8 text-center">
      <p className="text-sm font-medium text-[var(--amanah-text-muted)]">{message}</p>
    </div>
  );
}
