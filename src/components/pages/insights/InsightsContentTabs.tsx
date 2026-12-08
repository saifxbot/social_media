'use client';

import { getInsightsViewsTabs, type InsightsViewsTabId } from '@/lib/analytics/insights-content-tabs';
import { AmanahTab, AmanahTabList, AmanahTabs } from '@/components/shared/amanah';

type InsightsContentTabsProps = {
  activeTab: InsightsViewsTabId;
  onChange: (tab: InsightsViewsTabId) => void;
};

export function InsightsContentTabs({ activeTab, onChange }: InsightsContentTabsProps) {
  const tabs = getInsightsViewsTabs();

  return (
    <AmanahTabs variant="pill" value={activeTab} onValueChange={(tab) => onChange(tab as InsightsViewsTabId)}>
      <AmanahTabList>
        {tabs.map((tab) => (
          <AmanahTab key={tab.id} value={tab.id} className="!py-1.5 font-semibold">
            {tab.label}
          </AmanahTab>
        ))}
      </AmanahTabList>
    </AmanahTabs>
  );
}
