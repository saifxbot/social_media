'use client';

import { useState } from 'react';
import { Eye, Heart, UserPlus, Info, TrendingUp, TrendingDown } from 'lucide-react';
import type { BusinessPageInsightsData } from '@/lib/analytics/business-page-insights';
import type { InsightsPeriodParam } from '@/lib/analytics/insights-period';
import type { InsightsViewsTabId } from '@/lib/analytics/insights-content-tabs';
import { AmanahCard } from '@/components/shared/amanah';
import { InsightsContentTabs } from './InsightsContentTabs';
import { InsightsPeriodSelector } from './InsightsPeriodSelector';
import { InsightsTrendChart, type InsightsMetricKey, type InsightsTrendPoint } from './InsightsTrendChart';
import { useTranslations } from 'next-intl';

type MetricConfig = {
  key: InsightsMetricKey;
  label: string;
  icon: React.ElementType;
  value: number;
  delta: number;
  trend: InsightsTrendPoint[];
};

function DeltaIndicator({ delta }: { delta: number }) {
  if (delta === 0) {
    return <span className="text-xs font-medium text-muted-foreground">— 0%</span>;
  }

  const positive = delta > 0;
  const Icon = positive ? TrendingUp : TrendingDown;

  return (
    <span
      className={`inline-flex items-center gap-0.5 text-xs font-semibold ${
        positive ? 'text-green-500' : 'text-red-400'
      }`}>
      <Icon className="h-3 w-3" />
      {positive ? '' : ''}
      {Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 1 })}%
    </span>
  );
}

type InsightsOverviewPanelProps = {
  insights: BusinessPageInsightsData;
  period: InsightsPeriodParam;
  onPeriodChange: (period: InsightsPeriodParam) => void;
  contentTab: InsightsViewsTabId;
  onContentTabChange: (tab: InsightsViewsTabId) => void;
};

export function InsightsOverviewPanel({
  insights,
  period,
  onPeriodChange,
  contentTab,
  onContentTabChange,
}: InsightsOverviewPanelProps) {
  const t = useTranslations('pages');
  const [selectedMetric, setSelectedMetric] = useState<InsightsMetricKey>('views');

  const metrics: MetricConfig[] = [
    {
      key: 'views',
      label: t('insightsViews'),
      icon: Eye,
      value: insights.summary.views.value,
      delta: insights.summary.views.delta,
      trend: insights.viewsTrend,
    },
    {
      key: 'engagement',
      label: t('insightsEngagement'),
      icon: Heart,
      value: insights.summary.engagement.value,
      delta: insights.summary.engagement.delta,
      trend: insights.engagementTrend,
    },
    {
      key: 'followers',
      label: t('netFollows'),
      icon: UserPlus,
      value: insights.summary.newFollowers.value,
      delta: insights.summary.newFollowers.delta,
      trend: insights.followersTrend,
    },
  ];

  const activeMetric = metrics.find((m) => m.key === selectedMetric) ?? metrics[0];

  return (
    <AmanahCard variant="outlined" className="!bg-card/60 p-5">
      {/* Panel header */}
      <div className="mb-4">
        <h2 className="text-xl font-bold text-foreground">{t('insightsViews')}</h2>
        <p className="text-sm text-muted-foreground">{t('learnContentPerformance')}</p>
      </div>

      {/* Content tabs + period selector — Facebook-style toolbar row */}
      <div className="mb-5 flex flex-wrap items-center justify-between gap-3 border-b border-border/30 pb-3">
        <div className="min-w-0">
          <InsightsContentTabs activeTab={contentTab} onChange={onContentTabChange} />
          <p className="mt-1.5 text-xs text-muted-foreground">
            {contentTab === 'all'
              ? t('viewsTabAllHint')
              : contentTab === 'page'
              ? t('viewsTabPageHint')
              : t('viewsTabPostsHint')}
          </p>
        </div>
        <InsightsPeriodSelector value={period} onChange={onPeriodChange} />
      </div>

      {/* Selectable metric cards */}
      <div className="mb-2 grid gap-3 sm:grid-cols-3">
        {metrics.map(({ key, label, icon: Icon, value, delta }) => {
          const selected = selectedMetric === key;
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedMetric(key)}
              className={`rounded-xl border p-4 text-left transition ${
                selected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                  : 'border-border/40 bg-background/40 hover:border-border/70 hover:bg-background/60'
              }`}>
              <div className="mb-2 flex items-center justify-between">
                <span
                  className={`flex h-8 w-8 items-center justify-center rounded-full ${
                    selected ? 'bg-primary/15 text-primary' : 'bg-muted/50 text-muted-foreground'
                  }`}>
                  <Icon className="h-4 w-4" />
                </span>
                <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
              </div>
              <p className="text-2xl font-bold text-foreground">{value.toLocaleString()}</p>
              <div className="mt-0.5 flex items-center justify-between gap-2">
                <span className="text-xs text-muted-foreground">{label}</span>
                <DeltaIndicator delta={delta} />
              </div>
            </button>
          );
        })}
      </div>

      {/* Trend chart for selected metric */}
      <div className="mt-4 border-t border-border/30 pt-4">
        <InsightsTrendChart data={activeMetric.trend} metric={activeMetric.key} />
      </div>
    </AmanahCard>
  );
}
