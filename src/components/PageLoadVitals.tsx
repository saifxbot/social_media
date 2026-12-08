'use client';

import { useReportWebVitals } from 'next/web-vitals';
import { EVENTS } from '@/lib/analytics-events';
import { resolvePageLoadSurface, toPageLoadLCPProps } from '@/lib/analytics/page-load-lcp-event';
import { trackEvent } from '@/lib/event-tracker';

type Reporter = Parameters<typeof useReportWebVitals>[0];

// Next.js requires a stable callback reference to avoid duplicate reporting.
const reportPageLoad: Reporter = (metric) => {
  const surface = resolvePageLoadSurface(window.location.hostname, window.location.pathname);
  const properties = toPageLoadLCPProps(metric, surface);
  if (!properties) return;
  trackEvent({ event_name: EVENTS.PAGE_LOAD_LCP, properties: { ...properties } });
};

export function PageLoadVitals() {
  useReportWebVitals(reportPageLoad);
  return null;
}
