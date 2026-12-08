import type { PageLoadLCPProps } from '@/lib/analytics-events';

export type PageLoadSurface = PageLoadLCPProps['surface'];

export function resolvePageLoadSurface(hostname: string, pathname: string): PageLoadSurface {
  return pathname === '/admin' ||
    pathname.startsWith('/admin/') ||
    hostname.startsWith('admin.') ||
    hostname.startsWith('admin-')
    ? 'admin'
    : 'social';
}

/** Accept browser LCP reports only; never substitute DOM interactive for TTI. */
export function toPageLoadLCPProps(
  metric: { name: string; id: string; value: number; navigationType?: string },
  surface: PageLoadSurface,
): PageLoadLCPProps | null {
  if (
    metric.name !== 'LCP' ||
    !metric.id.trim() ||
    !Number.isFinite(metric.value) ||
    metric.value <= 0 ||
    metric.value > 300000
  ) {
    return null;
  }

  const lcpMs = Math.round(metric.value);
  if (lcpMs === 0) return null;

  return {
    metric_id: metric.id,
    lcp_ms: lcpMs,
    surface,
    navigation_type: metric.navigationType ?? 'unknown',
    metric_version: 1,
  };
}
