'use client';

import { useQuery } from '@tanstack/react-query';
import type { BusinessPageInsightsData, InsightsContentTab } from '@/lib/analytics/business-page-insights';
import type { InsightsPeriodParam } from '@/lib/analytics/insights-period';
import { DEFAULT_INSIGHTS_PERIOD } from '@/lib/analytics/insights-period';

export function useBusinessPageInsights(
  pageId: string,
  tab: InsightsContentTab = 'all',
  period: InsightsPeriodParam = DEFAULT_INSIGHTS_PERIOD,
  enabled = true,
) {
  return useQuery<BusinessPageInsightsData>({
    queryKey: ['business-page-insights', pageId, tab, period],
    queryFn: async () => {
      const res = await fetch(
        `/api/analytics/business-pages/${pageId}/insights?tab=${tab}&period=${period}`,
      );
      if (!res.ok) throw new Error('Failed to load insights');
      return res.json();
    },
    enabled: Boolean(pageId) && enabled,
    refetchInterval: 60_000,
  });
}
