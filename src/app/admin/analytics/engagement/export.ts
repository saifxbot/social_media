import type { ActiveUserTrendPoint } from '../../components/analytics/engagement/ActiveUsersChart';

interface EngagementExportData {
  generatedAt: string;
  trendDays: number;
  overview: {
    dau: number;
    wau: number;
    mau: number;
    dauMauRatio: string;
    wauMauRatio: string;
    avgSessionDuration: number;
  };
  activeUserTrend: ActiveUserTrendPoint[];
  engagementTrend: Array<{ date: string; sessions: number; pageViews: number }>;
  topFeatures: Array<{ feature: string; count: number }>;
  summary: Array<{ metric: string; value: string | number | null; unit: string; window: string; status: string }>;
}

function cell(value: string | number): string {
  const text = String(value);
  // CSV consumers such as Excel can evaluate values beginning with formula characters.
  const safe = /^[\s]*[=+@-]/.test(text) ? `'${text}` : text;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildEngagementCsv(data: EngagementExportData): string {
  const rows: Array<Array<string | number>> = [
    ['section', 'metric', 'date', 'value', 'unit', 'window', 'generated_at_utc', 'status'],
  ];
  const add = (
    section: string,
    metric: string,
    date: string,
    value: string | number,
    unit: string,
    window: string,
    status = 'ready',
  ) => rows.push([section, metric, date, value, unit, window, data.generatedAt, status]);

  const latestDate = data.activeUserTrend.at(-1)?.date ?? '';
  add('overview', 'DAU', latestDate, data.overview.dau, 'users', '1 UTC day');
  add('overview', 'WAU', latestDate, data.overview.wau, 'users', 'rolling 7 UTC days');
  add('overview', 'MAU', latestDate, data.overview.mau, 'users', 'rolling 30 UTC days');
  add('overview', 'DAU/MAU', latestDate, data.overview.dauMauRatio, 'percent', 'latest UTC day');
  add('overview', 'WAU/MAU', latestDate, data.overview.wauMauRatio, 'percent', 'latest UTC day');
  add(
    'overview',
    'Average session duration',
    '',
    data.overview.avgSessionDuration,
    'seconds',
    `${data.trendDays} days`,
  );
  for (const metric of data.summary) {
    add('summary', metric.metric, '', metric.value ?? '', metric.unit, metric.window, metric.status);
  }
  for (const point of data.activeUserTrend) {
    add('active_users', 'DAU', point.date, point.dau, 'users', '1 UTC day');
    add('active_users', 'WAU', point.date, point.wau, 'users', 'rolling 7 UTC days');
    add('active_users', 'MAU', point.date, point.mau, 'users', 'rolling 30 UTC days');
  }
  for (const point of data.engagementTrend) {
    add('engagement', 'Sessions', point.date, point.sessions, 'sessions', '1 day');
    add('engagement', 'Page views', point.date, point.pageViews, 'views', '1 day');
  }
  for (const feature of data.topFeatures) {
    add('top_features', feature.feature, '', feature.count, 'events', `${data.trendDays} days`);
  }
  return '\uFEFF' + rows.map((row) => row.map(cell).join(',')).join('\r\n') + '\r\n';
}
