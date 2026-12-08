'use client';

import { useEffect, useMemo, useState } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  Line,
  LineChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { Activity, Download, RefreshCw, Users } from 'lucide-react';
import CohortSparkline from './CohortSparkline';
import { getCountryName } from '@/lib/location/countries';

type Dimension = 'country' | 'gender' | 'age' | 'interest' | 'signup_week';
type Metric = 'active' | 'activeRate' | 'sessionsPerActive' | 'durationMinutes' | 'd7Rate';
type CohortData = {
  generatedAt: string;
  days: number;
  dimension: Dimension;
  summary: {
    registered: number;
    active: number;
    sessions: number;
    d7: number | null;
  };
  trend: Array<{
    date: string;
    registrations: number;
    active: number;
    sessions: number;
  }>;
  segments: Array<{
    label: string;
    users: number;
    active: number;
    sessions: number;
    activeRate: number | null;
    sessionsPerActive: number | null;
    durationMinutes: number | null;
    d7Rate: number | null;
    d7Eligible: number;
  }>;
  weekly: Array<{
    week: string;
    signups: number;
    d1: number | null;
    d7: number | null;
    d30: number | null;
    d1Eligible: number;
    d7Eligible: number;
    d30Eligible: number;
  }>;
};

const dimensions: Array<{ id: Dimension; label: string }> = [
  { id: 'country', label: 'Country' },
  { id: 'gender', label: 'Gender' },
  { id: 'age', label: 'Age' },
  { id: 'interest', label: 'Interest' },
  { id: 'signup_week', label: 'Sign-up week' },
];
const metrics: Array<{ id: Metric; label: string; unit: string }> = [
  { id: 'active', label: 'Active users', unit: '' },
  { id: 'activeRate', label: 'Active share', unit: '%' },
  { id: 'sessionsPerActive', label: 'Sessions / active user', unit: '' },
  { id: 'durationMinutes', label: 'Avg session duration', unit: ' min' },
  { id: 'd7Rate', label: 'D7 signup retention', unit: '%' },
];
const chartColor = '#34d399';
const panel = 'rounded-xl border border-gray-800 bg-[#111111] p-5';
const tooltipStyle = {
  backgroundColor: '#171717',
  border: '1px solid #374151',
  borderRadius: 8,
  color: '#fff',
};

function display(value: number | null | undefined, unit = '') {
  return value === null || value === undefined ? '—' : `${value.toLocaleString()}${unit}`;
}

function labelFor(dimension: Dimension, label: string) {
  if (dimension === 'country') return getCountryName(label) || label;
  if (dimension === 'gender' || dimension === 'interest') return label.replaceAll('_', ' ');
  return label;
}

function csvCell(value: string | number | null) {
  const text = value === null ? '' : String(value);
  const safe = /^\s*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replaceAll('"', '""')}"`;
}

function downloadCsv(data: CohortData) {
  const rows: Array<Array<string | number | null>> = [
    ['section', 'dimension', 'cohort', 'metric', 'value', 'unit', 'eligible', 'window_days', 'generated_at_utc'],
  ];
  for (const segment of data.segments) {
    for (const metric of metrics) {
      rows.push([
        'comparison',
        data.dimension,
        labelFor(data.dimension, segment.label),
        metric.label,
        segment[metric.id],
        metric.unit.trim(),
        metric.id === 'd7Rate' ? segment.d7Eligible : segment.users,
        data.days,
        data.generatedAt,
      ]);
    }
    rows.push([
      'comparison',
      data.dimension,
      labelFor(data.dimension, segment.label),
      'Registered users',
      segment.users,
      'users',
      '',
      data.days,
      data.generatedAt,
    ]);
  }
  for (const day of data.trend) {
    for (const key of ['registrations', 'active', 'sessions'] as const) {
      rows.push([
        'daily_trend',
        'date',
        day.date,
        key,
        day[key],
        key === 'sessions' ? 'sessions' : 'users',
        '',
        data.days,
        data.generatedAt,
      ]);
    }
  }
  for (const week of data.weekly) {
    rows.push(['signup_week', 'week', week.week, 'Signups', week.signups, 'users', '', data.days, data.generatedAt]);
    for (const key of ['d1', 'd7', 'd30'] as const) {
      rows.push([
        'signup_week',
        'week',
        week.week,
        `${key.toUpperCase()} retention`,
        week[key],
        '%',
        week[`${key}Eligible`],
        data.days,
        data.generatedAt,
      ]);
    }
  }
  const csv = '\uFEFF' + rows.map((row) => row.map(csvCell).join(',')).join('\r\n') + '\r\n';
  const url = URL.createObjectURL(new Blob([csv], { type: 'text/csv;charset=utf-8' }));
  const link = document.createElement('a');
  link.href = url;
  link.download = `amanah-cohorts-${data.dimension}-${data.days}d.csv`;
  link.click();
  URL.revokeObjectURL(url);
}

export default function CohortsPage() {
  const [days, setDays] = useState(28);
  const [dimension, setDimension] = useState<Dimension>('country');
  const [metric, setMetric] = useState<Metric>('active');
  const [data, setData] = useState<CohortData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState('');

  useEffect(() => {
    const controller = new AbortController();
    setLoading(true);
    setError('');
    fetch(`/api/analytics/admin/cohorts?days=${days}&dimension=${dimension}`, {
      signal: controller.signal,
    })
      .then(async (response) => {
        if (!response.ok)
          throw new Error(
            response.status === 403 ? 'You do not have analytics access.' : 'Cohort data is unavailable.',
          );
        return (await response.json()) as CohortData;
      })
      .then(setData)
      .catch((cause) => {
        if (!controller.signal.aborted) {
          setData(null);
          setError(cause.message);
        }
      })
      .finally(() => {
        if (!controller.signal.aborted) setLoading(false);
      });
    return () => controller.abort();
  }, [days, dimension]);

  const comparison = useMemo(
    () =>
      data?.segments.map((segment) => ({
        ...segment,
        name: labelFor(dimension, segment.label),
        value: segment[metric],
      })) ?? [],
    [data, dimension, metric],
  );
  const metricInfo = metrics.find((item) => item.id === metric)!;
  const cards = data
    ? [
        {
          title: 'Registered users',
          value: display(data.summary.registered),
          detail: 'Current non-deleted accounts',
          key: 'registrations' as const,
          trendLabel: 'Daily new registrations',
        },
        {
          title: 'Active users',
          value: display(data.summary.active),
          detail: `Distinct users with a session in ${days} days`,
          key: 'active' as const,
          trendLabel: 'Daily active users',
        },
        {
          title: 'Sessions',
          value: display(data.summary.sessions),
          detail: `Started in the last ${days} days`,
          key: 'sessions' as const,
          trendLabel: 'Daily sessions',
        },
        {
          title: 'D7 signup retention',
          value: display(data.summary.d7, '%'),
          detail: 'Matured signup cohorts; return on days 6–8',
          key: 'd7' as const,
          trendLabel: 'Weekly signup cohort D7 retention',
        },
      ]
    : [];

  return (
    <div className="min-h-screen bg-[#0a0a0a] p-4 text-white md:p-8">
      <div className="mx-auto max-w-7xl space-y-6">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div>
            <h1 className="text-2xl font-semibold">Cohort analysis</h1>
            <p className="mt-1 text-sm text-gray-400">
              Compare real user and session cohorts across the same reporting window.
            </p>
          </div>
          <div className="flex gap-2">
            <select
              aria-label="Reporting period"
              className="rounded-lg border border-gray-700 bg-[#171717] px-3 py-2 text-sm"
              value={days}
              onChange={(event) => setDays(Number(event.target.value))}>
              <option value={7}>Last 7 days</option>
              <option value={28}>Last 28 days</option>
              <option value={90}>Last 90 days</option>
            </select>
            <button
              type="button"
              disabled={!data || loading}
              onClick={() => data && downloadCsv(data)}
              className="flex items-center gap-2 rounded-lg bg-emerald-600 px-3 py-2 text-sm font-medium hover:bg-emerald-500 disabled:opacity-50">
              <Download size={16} /> Export CSV
            </button>
          </div>
        </div>
        {loading && (
          <div className={`${panel} flex items-center gap-2 text-gray-400`}>
            <RefreshCw className="h-4 w-4 animate-spin" /> Loading cohorts
          </div>
        )}
        {error && (
          <div role="alert" className={`${panel} text-amber-300`}>
            {error}
          </div>
        )}
        {!loading && data && (
          <>
            <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
              {cards.map((card) => (
                <div key={card.title} className={panel}>
                  <div className="flex items-center justify-between text-sm text-gray-400">
                    <span>{card.title}</span>
                    {card.key === 'sessions' ? <Activity size={16} /> : <Users size={16} />}
                  </div>
                  <div className="mt-3 text-3xl font-semibold">{card.value}</div>
                  <p className="mt-2 text-xs text-gray-500">{card.detail}</p>
                  <CohortSparkline
                    label={card.trendLabel}
                    points={
                      card.key === 'd7'
                        ? data.weekly.map((point) => ({
                            date: point.week,
                            value: point.d7,
                          }))
                        : data.trend.map((point) => ({
                            date: point.date,
                            value: point[card.key as 'registrations' | 'active' | 'sessions'],
                          }))
                    }
                  />
                  <p className="mt-1 text-xs text-gray-500">{card.trendLabel}</p>
                </div>
              ))}
            </div>
            <section className={panel}>
              <h2 className="text-lg font-medium">Compare cohorts</h2>
              <p className="mt-1 text-xs text-gray-500">
                Interest cohorts may overlap. D7 uses only signups old enough to complete the return window.
              </p>
              <div className="mt-4 flex flex-wrap gap-2">
                {dimensions.map((item) => (
                  <button
                    type="button"
                    key={item.id}
                    onClick={() => setDimension(item.id)}
                    className={`rounded-lg px-3 py-2 text-sm ${
                      dimension === item.id ? 'bg-emerald-600 text-white' : 'bg-[#222] text-gray-300 hover:bg-[#333]'
                    }`}>
                    {item.label}
                  </button>
                ))}
              </div>
              <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-medium text-gray-300">
                  {metricInfo.label} by {dimensions.find((item) => item.id === dimension)?.label}
                </h3>
                <select
                  aria-label="Comparison metric"
                  className="rounded-lg border border-gray-700 bg-[#171717] px-3 py-2 text-sm"
                  value={metric}
                  onChange={(event) => setMetric(event.target.value as Metric)}>
                  {metrics.map((item) => (
                    <option key={item.id} value={item.id}>
                      {item.label}
                    </option>
                  ))}
                </select>
              </div>
              {comparison.length ? (
                <div className="mt-4 h-72" role="img" aria-label={`${metricInfo.label} by ${dimension}`}>
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={comparison.slice(0, 12)} margin={{ top: 5, right: 15, bottom: 30, left: 5 }}>
                      <CartesianGrid stroke="#292929" vertical={false} />
                      <XAxis
                        dataKey="name"
                        stroke="#9ca3af"
                        angle={-25}
                        textAnchor="end"
                        height={65}
                        interval={0}
                        tick={{ fontSize: 11 }}
                      />
                      <YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} />
                      <Tooltip
                        contentStyle={tooltipStyle}
                        formatter={(value) => display(Number(value), metricInfo.unit)}
                      />
                      <Bar dataKey="value" name={metricInfo.label} fill={chartColor} radius={[4, 4, 0, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              ) : (
                <p className="mt-4 text-sm text-gray-500">No cohorts in this window.</p>
              )}
              <div className="mt-5 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-gray-700 text-gray-400">
                    <tr>
                      <th className="py-3 pr-5">Cohort</th>
                      <th className="pr-5">Users</th>
                      <th className="pr-5">Active</th>
                      <th className="pr-5">Active share</th>
                      <th className="pr-5">Sessions / active</th>
                      <th className="pr-5">Avg duration</th>
                      <th>D7 retention</th>
                    </tr>
                  </thead>
                  <tbody>
                    {comparison.map((row) => (
                      <tr key={row.label} className="border-b border-gray-800">
                        <td className="py-3 pr-5 font-medium">{row.name}</td>
                        <td className="pr-5">{display(row.users)}</td>
                        <td className="pr-5">{display(row.active)}</td>
                        <td className="pr-5">{display(row.activeRate, '%')}</td>
                        <td className="pr-5">{display(row.sessionsPerActive)}</td>
                        <td className="pr-5">{display(row.durationMinutes, ' min')}</td>
                        <td>{display(row.d7Rate, '%')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
            <div className="grid gap-4 lg:grid-cols-2">
              <section className={panel}>
                <h2 className="text-lg font-medium">Daily activity</h2>
                <p className="mt-1 text-xs text-gray-500">New registrations, active users and sessions by UTC day</p>
                <div className="mt-5 h-72" role="img" aria-label="Daily cohort activity chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.trend}>
                      <CartesianGrid stroke="#292929" vertical={false} />
                      <XAxis dataKey="date" stroke="#9ca3af" tick={{ fontSize: 10 }} minTickGap={18} />
                      <YAxis stroke="#9ca3af" tick={{ fontSize: 11 }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Line dataKey="registrations" stroke="#60a5fa" dot={false} strokeWidth={2} />
                      <Line dataKey="active" stroke="#34d399" dot={false} strokeWidth={2} />
                      <Line dataKey="sessions" stroke="#fbbf24" dot={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
              <section className={panel}>
                <h2 className="text-lg font-medium">Signup cohort retention</h2>
                <p className="mt-1 text-xs text-gray-500">
                  D1, D7 and D30 return rates by UTC signup week; immature rates are omitted
                </p>
                <div className="mt-5 h-72" role="img" aria-label="Signup cohort retention chart">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.weekly}>
                      <CartesianGrid stroke="#292929" vertical={false} />
                      <XAxis dataKey="week" stroke="#9ca3af" tick={{ fontSize: 10 }} />
                      <YAxis stroke="#9ca3af" domain={[0, 100]} tick={{ fontSize: 11 }} unit="%" />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Line dataKey="d1" name="D1" stroke="#60a5fa" connectNulls={false} strokeWidth={2} />
                      <Line dataKey="d7" name="D7" stroke="#34d399" connectNulls={false} strokeWidth={2} />
                      <Line dataKey="d30" name="D30" stroke="#fbbf24" connectNulls={false} strokeWidth={2} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </section>
            </div>
            <section className={panel}>
              <h2 className="text-lg font-medium">Signup week details</h2>
              <div className="mt-4 overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-gray-700 text-gray-400">
                    <tr>
                      <th className="py-3">Week (UTC)</th>
                      <th>Signups</th>
                      <th>D1</th>
                      <th>D7</th>
                      <th>D30</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data.weekly.map((row) => (
                      <tr key={row.week} className="border-b border-gray-800">
                        <td className="py-3">{row.week}</td>
                        <td>{display(row.signups)}</td>
                        <td>{display(row.d1, '%')}</td>
                        <td>{display(row.d7, '%')}</td>
                        <td>{display(row.d30, '%')}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </section>
          </>
        )}
      </div>
    </div>
  );
}
