// hooks/useNavigationTracking.ts
'use client';

import { usePathname, useSearchParams } from 'next/navigation';
import { useEffect, useRef } from 'react';
import { eventTracker } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { PageViewedProps } from '@/lib/analytics-events';
import { getAcquisitionAttribution } from '@/lib/analytics/acquisition-attribution';

export function useNavigationTracking(userId?: string | null) {
  const pathname = usePathname();
  const searchParams = useSearchParams();
  const previousPathnameRef = useRef<string | null>(null);

  useEffect(() => {
    eventTracker.setAuthenticatedUserId(userId);
    return () => eventTracker.setAuthenticatedUserId(null);
  }, [userId]);

  useEffect(() => {
    const previousPath = previousPathnameRef.current;
    const currentPath = pathname;

    eventTracker.track({
      event_name: EVENTS.PAGE_VIEWED,
      user_id: userId,
      properties: {
        page_name: resolvePageName(pathname),
        page_path: currentPath,
        referrer_page: previousPath ?? undefined,
        business_page_id: resolveBusinessPageId(currentPath),
        ...(currentPath === '/' && !userId
          ? getAcquisitionAttribution(window.location.search, document.referrer, window.location.origin)
          : {}),
      } satisfies PageViewedProps,
    });

    previousPathnameRef.current = currentPath;
  }, [pathname, searchParams, userId]); // searchParams catches ?tab= changes too
}

function resolvePageName(pathname: string): string {
  if (pathname === '/') return 'home';
  if (pathname.startsWith('/watch/')) return 'video_player';
  if (pathname.startsWith('/channel/')) return 'channel_page';
  if (pathname.startsWith('/profile/')) return 'profile_page';
  if (pathname.startsWith('/pages/') && !pathname.includes('/dashboard')) return 'business_page';
  if (pathname === '/explore') return 'explore';
  if (pathname === '/search') return 'search_results';
  // fallback — strip leading slash, replace / with _
  return pathname.slice(1).replace(/\//g, '_') || 'unknown';
}

function resolveBusinessPageId(pathname: string): string | undefined {
  const match = pathname.match(/^\/pages\/([^/]+)$/);
  return match?.[1];
}
