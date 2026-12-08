jest.mock('@/lib/clickhouse', () => ({ queryClickHouse: jest.fn() }));

import { queryClickHouse } from '@/lib/clickhouse';
import { getQualifiedViewsMetric } from '@/lib/analytics/qualified-views';
import { QualifiedViewAccumulator, isQualifiedPlaybackActive } from '@/lib/analytics/qualified-view-accumulator';

const queryMock = queryClickHouse as jest.MockedFunction<typeof queryClickHouse>;

describe('Qualified View cumulative active playback', () => {
  it('requires a visible tab, at least half a viewport, and playing data', () => {
    const active = { tabVisible: true, viewportRatio: 0.5, paused: false, ended: false, seeking: false, readyState: 2 };
    expect(isQualifiedPlaybackActive(active)).toBe(true);
    expect(isQualifiedPlaybackActive({ ...active, viewportRatio: 0.49 })).toBe(false);
    expect(isQualifiedPlaybackActive({ ...active, tabVisible: false })).toBe(false);
    expect(isQualifiedPlaybackActive({ ...active, paused: true })).toBe(false);
    expect(isQualifiedPlaybackActive({ ...active, seeking: true })).toBe(false);
    expect(isQualifiedPlaybackActive({ ...active, readyState: 1 })).toBe(false);
  });

  it('combines visible playback segments but excludes paused or hidden intervals', () => {
    const view = new QualifiedViewAccumulator();
    for (let i = 0; i < 8; i++) expect(view.tick(250, true)).toBe(false);
    expect(view.tick(5000, false)).toBe(false);
    expect(view.tick(1000, true)).toBe(false); // suspicious timer gaps are capped at 500ms
    expect(view.tick(500, true)).toBe(true);
    expect(view.watchedMs).toBe(3000);
    expect(view.tick(500, true)).toBe(false); // only one event per playback
  });

  it('rejects invalid durations', () => {
    const view = new QualifiedViewAccumulator();
    expect(view.tick(Number.NaN, true)).toBe(false);
    expect(view.tick(-100, true)).toBe(false);
    expect(view.watchedMs).toBe(0);
  });
});

describe('getQualifiedViewsMetric', () => {
  beforeEach(() => jest.clearAllMocks());

  it('counts distinct qualified playback IDs in a rolling 30-day window', async () => {
    queryMock.mockResolvedValue([{ qualified_views: '12' }]);
    await expect(getQualifiedViewsMetric()).resolves.toEqual({ available: true, periodDays: 30, qualifiedViews: 12 });
    const query = queryMock.mock.calls[0][0];
    expect(query).toContain("event_name = 'QualifiedView'");
    expect(query).toContain("uniqExact(JSONExtractString(properties, 'playback_id'))");
    expect(query).toContain('INTERVAL 30 DAY');
    expect(query).toContain("JSONExtractUInt(properties, 'metric_version') = 1");
  });

  it('distinguishes a valid zero from unavailable ClickHouse data', async () => {
    queryMock.mockResolvedValueOnce([{ qualified_views: 0 }]).mockResolvedValueOnce([]);
    await expect(getQualifiedViewsMetric()).resolves.toEqual({ available: true, periodDays: 30, qualifiedViews: 0 });
    await expect(getQualifiedViewsMetric()).resolves.toEqual({ available: false, periodDays: 30, qualifiedViews: 0 });
  });

  it('rejects malformed counts', async () => {
    queryMock.mockResolvedValue([{ qualified_views: '-1' }]);
    await expect(getQualifiedViewsMetric()).resolves.toEqual({ available: false, periodDays: 30, qualifiedViews: 0 });
  });
});
