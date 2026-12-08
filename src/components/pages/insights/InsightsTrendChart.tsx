'use client';

import { Area, AreaChart, CartesianGrid, ResponsiveContainer, Tooltip, XAxis, YAxis } from 'recharts';
import { useTranslations } from 'next-intl';

export type InsightsTrendPoint = {
  date: string;
  label: string;
  count: number;
};

export type InsightsMetricKey = 'views' | 'engagement' | 'followers' | 'likes' | 'comments' | 'shares';

const METRIC_LABEL_KEYS: Record<InsightsMetricKey, string> = {
  views: 'insightsViews',
  engagement: 'engagementHealth',
  followers: 'netFollows',
  likes: 'reactions',
  comments: 'commentsLabel',
  shares: 'sharesLabel',
};

function formatYAxis(value: number): string {
  if (value >= 1_000_000) return `${(value / 1_000_000).toFixed(1)}M`;
  if (value >= 10_000) return `${Math.round(value / 1_000)}K`;
  if (value >= 1_000) return value.toLocaleString('en-US');
  return String(value);
}

function CustomTooltip({
  active,
  payload,
  label,
  metric,
  metricLabel,
}: {
  active?: boolean;
  payload?: { value: number }[];
  label?: string;
  metric: InsightsMetricKey;
  metricLabel: string;
}) {
  if (!active || !payload?.length) return null;

  return (
    <div className="rounded-lg border border-border/60 bg-card px-3 py-2 shadow-lg">
      <p className="text-sm font-semibold text-foreground">
        {metricLabel}: {payload[0].value.toLocaleString()}
      </p>
      <p className="text-xs text-muted-foreground">{label}</p>
    </div>
  );
}

type InsightsTrendChartProps = {
  data: InsightsTrendPoint[];
  metric: InsightsMetricKey;
  height?: number;
};

function getXAxisInterval(pointCount: number): number {
  if (pointCount <= 14) return 0;
  if (pointCount <= 31) return 4;
  return Math.max(0, Math.floor(pointCount / 8) - 1);
}

export function InsightsTrendChart({ data, metric, height = 280 }: InsightsTrendChartProps) {
  const t = useTranslations('pages');
  const gradientId = `insights-area-${metric}`;
  const xAxisInterval = getXAxisInterval(data.length);
  const metricLabel = t(METRIC_LABEL_KEYS[metric]);

  return (
    <ResponsiveContainer width="100%" height={height}>
      <AreaChart data={data} margin={{ top: 8, right: 8, left: 0, bottom: 0 }}>
        <defs>
          <linearGradient id={gradientId} x1="0" y1="0" x2="0" y2="1">
            <stop offset="0%" stopColor="hsl(var(--primary))" stopOpacity={0.35} />
            <stop offset="100%" stopColor="hsl(var(--primary))" stopOpacity={0} />
          </linearGradient>
        </defs>

        <CartesianGrid vertical={false} stroke="hsl(var(--border))" strokeOpacity={0.4} strokeDasharray="0" />

        <XAxis
          dataKey="label"
          axisLine={false}
          tickLine={false}
          interval={xAxisInterval}
          tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
          dy={8}
        />

        <YAxis
          axisLine={false}
          tickLine={false}
          width={48}
          tickFormatter={formatYAxis}
          tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
        />

        <Tooltip
          content={<CustomTooltip metric={metric} metricLabel={metricLabel} />}
          cursor={{
            stroke: 'hsl(var(--foreground))',
            strokeWidth: 1,
            strokeDasharray: '4 4',
            strokeOpacity: 0.5,
          }}
        />

        <Area
          type="monotone"
          dataKey="count"
          stroke="hsl(var(--primary))"
          strokeWidth={2}
          fill={`url(#${gradientId})`}
          dot={false}
          activeDot={{
            r: 5,
            fill: 'hsl(var(--primary))',
            stroke: 'hsl(var(--background))',
            strokeWidth: 2,
          }}
        />
      </AreaChart>
    </ResponsiveContainer>
  );
}
