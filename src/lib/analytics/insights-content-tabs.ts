import type { InsightsContentTab } from '@/lib/analytics/business-page-insights';

/** UI tab ids for the Views insights section. Add new tabs here when ready. */
export type InsightsViewsTabId = 'all' | 'page' | 'posts';

export type InsightsViewsTabDefinition = {
  id: InsightsViewsTabId;
  label: string;
  /** Maps to the API `tab` query param consumed by getBusinessPageInsights. */
  apiTab: InsightsContentTab;
};

export const INSIGHTS_VIEWS_TABS: InsightsViewsTabDefinition[] = [
  { id: 'all', label: 'All views', apiTab: 'all' },
  { id: 'page', label: 'Page', apiTab: 'page' },
  { id: 'posts', label: 'Posts', apiTab: 'posts' },
];

export const DEFAULT_INSIGHTS_VIEWS_TAB: InsightsViewsTabId = 'all';

export function getInsightsViewsTabs(): InsightsViewsTabDefinition[] {
  return INSIGHTS_VIEWS_TABS;
}

export function parseInsightsViewsTab(value: string | null): InsightsViewsTabId {
  const match = INSIGHTS_VIEWS_TABS.find((tab) => tab.id === value);
  return match?.id ?? DEFAULT_INSIGHTS_VIEWS_TAB;
}

export function getApiTabForViewsTab(viewsTabId: InsightsViewsTabId): InsightsContentTab {
  return INSIGHTS_VIEWS_TABS.find((tab) => tab.id === viewsTabId)?.apiTab ?? 'all';
}
