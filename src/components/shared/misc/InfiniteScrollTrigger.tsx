'use client';

import { useEffect, useRef, type ReactNode } from 'react';
import useOnScreen from '@/hooks/useOnScreen';
import { AmanahSpinner } from '@/components/shared/amanah';

/**
 * Loads the next page automatically when it scrolls near the viewport, replacing a manual
 * "Load more" button. Keep it out of the tree (or pass `hasMore={false}`) when a load failed,
 * so a failing request isn't retried in a loop.
 */
export default function InfiniteScrollTrigger({
  hasMore,
  isLoading,
  onLoadMore,
  rootMargin = '400px',
  loadingIndicator,
}: {
  hasMore: boolean;
  isLoading: boolean;
  onLoadMore: () => void;
  rootMargin?: string;
  loadingIndicator?: ReactNode;
}) {
  const ref = useRef<HTMLDivElement>(null);
  const isVisible = useOnScreen(ref, rootMargin);

  // Re-runs when a load finishes, so a sentinel that is still on screen pulls the next page.
  useEffect(() => {
    if (isVisible && hasMore && !isLoading) onLoadMore();
  }, [isVisible, hasMore, isLoading, onLoadMore]);

  if (!hasMore) return null;

  return (
    <div ref={ref} className="flex min-h-[24px] justify-center py-3" aria-live="polite">
      {isLoading && (loadingIndicator ?? <AmanahSpinner />)}
    </div>
  );
}
