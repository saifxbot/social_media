'use client';

import { useAnalyticsTracking } from '@/hooks/useAnalyticsTracking';

/**
 * Client-side analytics tracking component
 * Automatically tracks sessions and page views
 */
export function AnalyticsTracker() {
  useAnalyticsTracking();
  return null;
}
