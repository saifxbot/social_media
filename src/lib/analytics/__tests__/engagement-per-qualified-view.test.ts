jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { getEngagementPerQualifiedView } from '@/lib/analytics/engagement-per-qualified-view';

const now = new Date('2026-11-23T12:00:00.000Z');
const trackingStart = new Date('2026-11-01T00:00:00.000Z');
const runQuery = jest.fn();
const dependencies = { readTrackingStart: async () => trackingStart, runQuery };

describe('Engagement Rates per Qualified View', () => {
  beforeEach(() => runQuery.mockReset());

  it('uses one post-deploy window and distinct playback/event IDs for video actions', async () => {
    runQuery.mockResolvedValue([{ qualified_views: '20', likes: '5', comments: '2', shares: '1', saves: '3' }]);
    const result = await getEngagementPerQualifiedView(now, dependencies);
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      qualifiedViews: 20,
      likesPer100Views: 25,
      commentsPer100Views: 10,
      sharesPer100Views: 5,
      savesPer100Views: 15,
      window: { start: trackingStart.toISOString(), end: now.toISOString() },
    });
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("uniqExactIf(JSONExtractString(properties, 'playback_id')");
    expect(query).toContain("JSONExtractUInt(properties, 'metric_version') = 1");
    expect(query).toContain("JSONExtractString(properties, 'object_type') = 'video'");
    expect(query).toContain("event_name = 'VideoSaved'");
    expect(params.window_start).toBe('2026-11-01 00:00:00.000');
  });

  it('does not call an empty cohort a zero rate', async () => {
    runQuery.mockResolvedValue([{ qualified_views: 0, likes: 0, comments: 0, shares: 0, saves: 0 }]);
    const result = await getEngagementPerQualifiedView(now, dependencies);
    expect(result).toMatchObject({ available: true, status: 'ready', likesPer100Views: null, savesPer100Views: null });
  });

  it('allows more than one action per playback without calling the rate a percentage', async () => {
    runQuery.mockResolvedValue([{ qualified_views: 1, likes: 2, comments: 0, shares: 0, saves: 0 }]);
    expect(await getEngagementPerQualifiedView(now, dependencies)).toMatchObject({ likesPer100Views: 200 });
  });

  it('distinguishes activation, missing ClickHouse, and invalid counts', async () => {
    expect(await getEngagementPerQualifiedView(now, { readTrackingStart: async () => null })).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(await getEngagementPerQualifiedView(now, { readTrackingStart: async () => trackingStart })).toMatchObject({
      available: false,
      status: 'unavailable',
    });
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      runQuery.mockResolvedValue([{ qualified_views: 3, likes: -1, comments: 0, shares: 0, saves: 0 }]);
      expect(await getEngagementPerQualifiedView(now, dependencies)).toMatchObject({
        available: false,
        status: 'unavailable',
      });
    } finally {
      log.mockRestore();
    }
  });
});
