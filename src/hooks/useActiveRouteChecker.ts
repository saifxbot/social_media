'use client';

import { usePathname } from 'next/navigation';

/**
 * `exact` matches the route only, not its sub-routes — for a parent route like
 * `/feed` whose children (`/feed/channels`) have their own nav entry.
 */
export function useActiveRouteChecker(route: string, exact = false) {
  const pathname = usePathname();
  const isActive =
    route.length === 1 || exact ? pathname === route : pathname === route || pathname.startsWith(`${route}/`);

  return [isActive] as const;
}
