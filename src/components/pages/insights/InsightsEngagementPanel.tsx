'use client';

import { useState } from 'react';
import { MessageCircle, Share2, Info, TrendingUp, TrendingDown, ThumbsUp } from 'lucide-react';
import type { BusinessPageInsightsData } from '@/lib/analytics/business-page-insights';
import { formatPreviousPeriodLabel, type InsightsPeriodParam } from '@/lib/analytics/insights-period';
import { AmanahCard } from '@/components/shared/amanah';
import { InsightsPeriodSelector } from './InsightsPeriodSelector';
import { InsightsTrendChart, type InsightsMetricKey, type InsightsTrendPoint } from './InsightsTrendChart';
import { useTranslations } from 'next-intl';

type EngagementMetricKey = 'engagement' | 'likes' | 'comments' | 'shares';

type BreakdownConfig = {
  key: EngagementMetricKey;
  chartKey: InsightsMetricKey;
  label: string;
  icon: React.ElementType;
  trend: InsightsTrendPoint[];
};

function sumTrendPoints(trend: InsightsTrendPoint[]): number {
  return trend.reduce((sum, point) => sum + Math.max(0, point.count), 0);
}

function DeltaIndicator({ delta, period }: { delta: number; period: InsightsPeriodParam }) {
  const positive = delta >= 0;
  const Icon = positive ? TrendingUp : TrendingDown;

  return (
    <p className={`inline-flex items-center gap-1 text-sm font-medium ${positive ? 'text-green-500' : 'text-red-400'}`}>
      <Icon className="h-3.5 w-3.5" />
      {positive ? '+' : ''}
      {Math.abs(delta).toLocaleString('en-US', { maximumFractionDigits: 1 })}% {formatPreviousPeriodLabel(period)}
    </p>
  );
}

type InsightsEngagementPanelProps = {
  insights: BusinessPageInsightsData;
  period: InsightsPeriodParam;
  onPeriodChange: (period: InsightsPeriodParam) => void;
};

export function InsightsEngagementPanel({ insights, period, onPeriodChange }: InsightsEngagementPanelProps) {
  const t = useTranslations('pages');
  const [selectedMetric, setSelectedMetric] = useState<EngagementMetricKey>('engagement');

  const breakdowns: BreakdownConfig[] = [
    {
      key: 'likes',
      chartKey: 'likes',
      label: t('reactions'),
      icon: ThumbsUp,
      trend: insights.engagementBreakdownTrends.likes,
    },
    {
      key: 'comments',
      chartKey: 'comments',
      label: t('commentsLabel'),
      icon: MessageCircle,
      trend: insights.engagementBreakdownTrends.comments,
    },
    {
      key: 'shares',
      chartKey: 'shares',
      label: t('sharesLabel'),
      icon: Share2,
      trend: insights.engagementBreakdownTrends.shares,
    },
  ];

  const activeTrend =
    selectedMetric === 'engagement'
      ? insights.engagementTrend
      : breakdowns.find((b) => b.key === selectedMetric)?.trend ?? insights.engagementTrend;

  const activeChartKey: InsightsMetricKey = selectedMetric === 'engagement' ? 'engagement' : selectedMetric;

  const activeValue = sumTrendPoints(activeTrend);

  const activeLabel =
    selectedMetric === 'engagement'
      ? t('engagementHealth')
      : breakdowns.find((b) => b.key === selectedMetric)?.label ?? t('engagementHealth');

  return (
    <AmanahCard variant="outlined" className="!bg-card/60 p-5">
      {/* Header row — Facebook-style */}
      <div className="mb-5 flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <h2 className="text-xl font-bold text-foreground">{t('engagementOverview')}</h2>
          <Info className="h-4 w-4 text-muted-foreground/60" />
        </div>
        <InsightsPeriodSelector value={period} onChange={onPeriodChange} />
      </div>

      {/* Metric summary above chart */}
      <div className="mb-4">
        <div className="flex items-center gap-2">
          <p className="text-3xl font-bold text-foreground">{activeValue.toLocaleString()}</p>
          <span className="flex items-center gap-1 text-lg font-semibold text-foreground">
            {activeLabel}
            <Info className="h-3.5 w-3.5 text-muted-foreground/60" />
          </span>
        </div>
        {selectedMetric === 'engagement' && (
          <div className="mt-1">
            <DeltaIndicator delta={insights.summary.engagement.delta} period={period} />
          </div>
        )}
      </div>

      {/* Trend chart */}
      <div className="mb-5 rounded-xl bg-background/30 p-2">
        <InsightsTrendChart data={activeTrend} metric={activeChartKey} />
      </div>

      {/* Breakdown cards — selectable, updates chart */}
      <div className="grid gap-3 sm:grid-cols-3">
        {breakdowns.map(({ key, label, icon: Icon, trend }) => {
          const selected = selectedMetric === key;
          const value = sumTrendPoints(trend);
          return (
            <button
              key={key}
              type="button"
              onClick={() => setSelectedMetric(selected ? 'engagement' : key)}
              className={`rounded-xl border p-4 text-left transition ${
                selected
                  ? 'border-primary bg-primary/5 ring-1 ring-primary/30'
                  : 'border-border/40 bg-background/40 hover:border-border/70 hover:bg-background/60'
              }`}>
              <span
                className={`mb-3 flex h-10 w-10 items-center justify-center rounded-full ${
                  selected ? 'bg-primary/15 text-primary' : 'bg-muted/50 text-muted-foreground'
                }`}>
                <Icon className="h-5 w-5" />
              </span>
              <p className="text-2xl font-bold text-foreground">{value.toLocaleString()}</p>
              <div className="mt-0.5 flex items-center gap-1">
                <span className="text-sm text-muted-foreground">{label}</span>
                <Info className="h-3 w-3 text-muted-foreground/60" />
              </div>
            </button>
          );
        })}
      </div>
    </AmanahCard>
  );
}
