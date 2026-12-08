'use client';

import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useLocale, useTranslations } from 'next-intl';

interface AnalyticsPoint {
  date: string;
  views: number;
  likes: number;
  comments: number;
  watchTime: number;
}

interface PerformanceChartsProps {
  data: AnalyticsPoint[];
}

export function PerformanceCharts({ data }: PerformanceChartsProps) {
  const t = useTranslations('channels');
  const locale = useLocale();

  const formatDate = (dateStr: string) => {
    const date = new Date(dateStr);
    return date.toLocaleDateString(locale, { month: 'short', day: 'numeric' });
  };

  const formatNumber = (num: number) => {
    if (num >= 1_000_000) return `${(num / 1_000_000).toFixed(1)}M`;
    if (num >= 1_000) return `${(num / 1_000).toFixed(1)}K`;
    return num.toString();
  };

  return (
    <div className="rounded-xl border border-gray-200 bg-background p-6 shadow-sm">
      <h3 className="mb-6 text-lg">{t('analyticsPerformanceOverTime')}</h3>

      <ResponsiveContainer width="100%" height={360}>
        <LineChart data={data}>
          <CartesianGrid strokeDasharray="3 3" stroke="#f0f0f0" />

          <XAxis dataKey="date" tickFormatter={formatDate} stroke="#9ca3af" style={{ fontSize: '12px' }} />

          <YAxis tickFormatter={formatNumber} stroke="#9ca3af" style={{ fontSize: '12px' }} />

          <Tooltip
            labelFormatter={formatDate}
            formatter={(value: number | undefined, name: string | undefined) => [
              value !== undefined ? value.toLocaleString(locale) : '',
              name ?? '',
            ]}
            contentStyle={{
              backgroundColor: 'white',
              border: '1px solid #e5e7eb',
              borderRadius: '8px',
              fontSize: '12px',
            }}
          />

          <Legend />

          <Line type="monotone" dataKey="views" name={t('analyticsViews')} stroke="#3b82f6" strokeWidth={2} dot={false} />
          <Line type="monotone" dataKey="likes" name={t('analyticsLikes')} stroke="#22c55e" strokeWidth={2} dot={false} />
          <Line
            type="monotone"
            dataKey="comments"
            name={t('analyticsComments')}
            stroke="#f97316"
            strokeWidth={2}
            dot={false}
          />
          <Line
            type="monotone"
            dataKey="watchTime"
            name={t('analyticsWatchTime')}
            stroke="#8b5cf6"
            strokeWidth={2}
            dot={false}
          />
        </LineChart>
      </ResponsiveContainer>
    </div>
  );
}
