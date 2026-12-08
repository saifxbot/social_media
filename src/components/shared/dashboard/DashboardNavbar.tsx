'use client';

import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/cn';

interface DashboardNavbarProps {
  title?: ReactNode;
  actions?: ReactNode;
  trailing?: ReactNode;
  className?: string;
  /** 'feed' sits inside the page's own column grid (search = feed column, trailing = sidebar column). */
  layout?: 'full' | 'feed';
}

export function DashboardNavbar({ title, actions, trailing, className, layout = 'full' }: DashboardNavbarProps) {
  const [isScrolled, setIsScrolled] = useState(false);

  useEffect(() => {
    const updateScrolledState = () => setIsScrolled(window.scrollY > 8);
    updateScrolledState();
    window.addEventListener('scroll', updateScrolledState, { passive: true });
    return () => window.removeEventListener('scroll', updateScrolledState);
  }, []);

  const titleClass = actions
    ? 'hidden shrink-0 truncate text-2xl font-bold tracking-tight text-foreground sm:block'
    : 'min-w-0 flex-1 truncate text-2xl font-bold tracking-tight text-foreground';

  if (layout === 'feed') {
    return (
      <div
        className={cn(
          'relative flex min-h-16 w-full items-center gap-3 py-3 md:sticky md:top-0 md:z-30 md:-mt-4 lg:col-span-full lg:grid lg:grid-cols-subgrid',
          // Background layer is always mounted and fades in/out, so it doesn't pop on scroll.
          'before:pointer-events-none before:absolute before:-inset-x-4 before:inset-y-0 before:-z-10 before:border-b before:border-border/40 before:bg-background/80 before:opacity-0 before:backdrop-blur-xl before:transition-opacity before:duration-300 before:ease-out',
          isScrolled && 'before:opacity-100',
          className,
        )}>
        <div className="mx-auto w-full min-w-0 max-w-[750px] flex-1">{actions}</div>
        <div className="hidden shrink-0 items-center gap-1 md:flex lg:justify-self-end">
          {trailing}
        </div>
      </div>
    );
  }

  return (
    <div
      className={cn(
        'flex min-h-16 w-full items-center justify-between gap-4 border-b border-border/40 bg-transparent px-4 py-2.5 transition-[background-color,border-radius,box-shadow,border-color] duration-200 sm:px-6 md:sticky md:top-0 md:z-30 md:-mx-4 md:-mt-4 md:w-[calc(100%+2rem)] md:px-6 lg:px-8',
        actions && 'lg:grid lg:grid-cols-[minmax(0,1fr)_minmax(12rem,35rem)_minmax(max-content,1fr)] lg:gap-6',
        isScrolled && 'rounded-b-2xl rounded-t-none border border-border/60 bg-background/90 shadow-md backdrop-blur-xl md:rounded-b-2xl md:rounded-t-none',
        className,
      )}>
      {title ? <h1 className={titleClass}>{title}</h1> : <div className="hidden lg:block" aria-hidden />}
      {actions && <div className="mx-auto min-w-0 max-w-[35rem] flex-1 lg:w-full lg:max-w-none">{actions}</div>}
      <div className="hidden shrink-0 items-center gap-2 md:flex md:justify-self-end">{trailing}</div>
    </div>
  );
}
