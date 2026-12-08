export type InsightsPeriodParam = '1' | '7' | '14' | '28' | '60' | '90' | 'year';

export const DEFAULT_INSIGHTS_PERIOD: InsightsPeriodParam = '28';

const VALID_PERIODS: InsightsPeriodParam[] = ['1', '7', '14', '28', '60', '90', 'year'];

export function parseInsightsPeriod(param: string | null): InsightsPeriodParam {
  if (param && VALID_PERIODS.includes(param as InsightsPeriodParam)) {
    return param as InsightsPeriodParam;
  }
  return DEFAULT_INSIGHTS_PERIOD;
}

export function resolvePeriodDays(period: InsightsPeriodParam): number {
  if (period === 'year') {
    const now = new Date();
    const start = new Date(now.getFullYear(), 0, 1);
    return Math.floor((now.getTime() - start.getTime()) / 86_400_000) + 1;
  }
  return Number(period);
}

function formatShortDate(d: Date): string {
  return d.toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
}

export function formatInsightsPeriodRange(period: InsightsPeriodParam): string {
  const end = new Date();
  if (period === '1') return formatShortDate(end);
  if (period === 'year') {
    const start = new Date(end.getFullYear(), 0, 1);
    return `${formatShortDate(start)}–${formatShortDate(end)}`;
  }
  const start = new Date();
  start.setDate(start.getDate() - (Number(period) - 1));
  return `${formatShortDate(start)}–${formatShortDate(end)}`;
}

export function formatInsightsPeriodLabel(period: InsightsPeriodParam): string {
  if (period === '1') return `Today: ${formatInsightsPeriodRange(period)}`;
  if (period === 'year') return `This year: ${formatInsightsPeriodRange(period)}`;
  return `Last ${period} days: ${formatInsightsPeriodRange(period)}`;
}

/** Label for period-over-period comparison (e.g. "from previous 28 days"). */
export function formatPreviousPeriodLabel(period: InsightsPeriodParam): string {
  if (period === '1') return 'from yesterday';
  if (period === 'year') return 'from previous year';
  return `from previous ${period} days`;
}

export function getPeriodDateBuckets(period: InsightsPeriodParam): { date: string; label: string }[] {
  if (period === 'year') {
    const end = new Date();
    const start = new Date(end.getFullYear(), 0, 1);
    const buckets: { date: string; label: string }[] = [];
    const cursor = new Date(start);
    while (cursor <= end) {
      buckets.push({
        date: cursor.toISOString().slice(0, 10),
        label: formatShortDate(cursor),
      });
      cursor.setDate(cursor.getDate() + 1);
    }
    return buckets;
  }

  const days = resolvePeriodDays(period);
  const buckets: { date: string; label: string }[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    buckets.push({
      date: d.toISOString().slice(0, 10),
      label: formatShortDate(d),
    });
  }
  return buckets;
}

export function getPeriodStartDate(period: InsightsPeriodParam): Date {
  const start = new Date();
  if (period === 'year') {
    start.setMonth(0, 1);
    start.setHours(0, 0, 0, 0);
    return start;
  }
  start.setDate(start.getDate() - resolvePeriodDays(period));
  start.setHours(0, 0, 0, 0);
  return start;
}

export const INSIGHTS_PERIOD_OPTIONS: { value: InsightsPeriodParam; title: string }[] = [
  { value: '1', title: 'Today' },
  { value: '7', title: 'Last 7 days' },
  { value: '14', title: 'Last 14 days' },
  { value: '28', title: 'Last 28 days' },
  { value: '60', title: 'Last 60 days' },
  { value: '90', title: 'Last 90 days' },
  { value: 'year', title: 'This year' },
];

/** Roll daily trend points into monthly buckets for year-long charts. */
export function aggregateDailyTrendForPeriod<T extends { date: string; label: string; count: number }>(
  trend: T[],
  period: InsightsPeriodParam,
): T[] {
  if (period !== 'year' || trend.length === 0) return trend;

  const byMonth = new Map<string, T>();
  for (const point of trend) {
    const d = new Date(`${point.date}T12:00:00`);
    const monthStart = new Date(d.getFullYear(), d.getMonth(), 1);
    const key = `${monthStart.getFullYear()}-${String(monthStart.getMonth() + 1).padStart(2, '0')}-01`;
    const label = monthStart.toLocaleDateString('en-GB', { month: 'short' });
    const existing = byMonth.get(key);
    if (existing) {
      existing.count += point.count;
    } else {
      byMonth.set(key, { ...point, date: key, label, count: point.count });
    }
  }

  return Array.from(byMonth.values()).sort((a, b) => a.date.localeCompare(b.date));
}
