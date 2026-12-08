'use client';

import { useQuery } from '@tanstack/react-query';
import type { BusinessPageAnalyticsOverview } from '@/lib/analytics/business-page-metrics';

export function useBusinessPageAnalytics(pageId: string, enabled = true) {
  return useQuery<BusinessPageAnalyticsOverview>({
    queryKey: ['business-page-analytics', pageId],
    queryFn: async () => {
      const res = await fetch(`/api/analytics/business-pages/${pageId}/overview`);
      if (!res.ok) throw new Error('Failed to load analytics');
      return res.json();
    },
    enabled: Boolean(pageId) && enabled,
    refetchInterval: 60_000,
  });
}
