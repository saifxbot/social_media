import { buildEngagementCsv } from '../export';

describe('Engagement CSV export', () => {
  it('exports the visible active-user and engagement trends with the selected period', () => {
    const csv = buildEngagementCsv({
      generatedAt: '2026-10-31T12:00:00.000Z',
      trendDays: 7,
      overview: { dau: 3, wau: 5, mau: 9, dauMauRatio: '33.3', wauMauRatio: '55.6', avgSessionDuration: 120 },
      activeUserTrend: [{ date: '2026-10-31', dau: 3, wau: 5, mau: 9 }],
      engagementTrend: [{ date: '2026-10-31', sessions: 7, pageViews: 11 }],
      topFeatures: [{ feature: 'Search', count: 4 }],
      summary: [{ metric: 'Search Success', value: null, unit: 'percent', window: '30 days', status: 'collecting' }],
    });

    expect(csv).toContain('"overview","DAU","2026-10-31","3","users","1 UTC day"');
    expect(csv).toContain('"active_users","WAU","2026-10-31","5","users","rolling 7 UTC days"');
    expect(csv).toContain('"engagement","Page views","2026-10-31","11","views","1 day"');
    expect(csv).toContain('"top_features","Search","","4","events","7 days"');
    expect(csv).toContain(
      '"summary","Search Success","","","percent","30 days","2026-10-31T12:00:00.000Z","collecting"',
    );
  });

  it('escapes quotes and prevents spreadsheet formula execution in feature names', () => {
    const csv = buildEngagementCsv({
      generatedAt: '2026-10-31T12:00:00.000Z',
      trendDays: 30,
      overview: { dau: 0, wau: 0, mau: 0, dauMauRatio: '0', wauMauRatio: '0', avgSessionDuration: 0 },
      activeUserTrend: [],
      engagementTrend: [],
      topFeatures: [{ feature: '=HYPERLINK("bad")', count: 1 }],
      summary: [],
    });

    expect(csv).toContain('"\'=HYPERLINK(""bad"")"');
  });
});
