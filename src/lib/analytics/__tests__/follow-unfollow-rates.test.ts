import { getFollowUnfollowRates } from '@/lib/analytics/follow-unfollow-rates';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-11-20T12:00:00.000Z');
const eventCounts = {
  active_users: '20',
  channel_added: '4',
  channel_removed: '1',
  business_page_added: '6',
  business_page_removed: '2',
};

describe('Follow and Unfollow Rates', () => {
  it('counts successful channel and business-page actions per 100 active users', async () => {
    const queryEvents = jest.fn().mockResolvedValue([eventCounts]);
    const metric = await getFollowUnfollowRates(now, {
      readTrackingStart: async () => new Date('2026-10-01T00:00:00.000Z'),
      queryEvents,
    });

    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: false,
      activeUsers: 20,
      followsAdded: 10,
      followsRemoved: 3,
      followsPer100ActiveUsers: 50,
      unfollowsPer100ActiveUsers: 15,
      netFollowsPer100ActiveUsers: 35,
      window: { start: '2026-10-21T12:00:00.000Z', end: now.toISOString() },
    });
    const [query, params] = queryEvents.mock.calls[0];
    expect(query).toContain("event_name = 'BusinessPageFollowAdded'");
    expect(query).toContain("event_name = 'SubscriptionAdded'");
    expect(query).toContain("JSONExtractString(properties, 'metric_source') = 'server_success'");
    expect(query).toContain('uniqExactIf(event_id');
    expect(query).toContain("uniqExactIf(ifNull(user_id, ''), notEmpty(ifNull(user_id, ''))) AS active_users");
    expect(params).toEqual({ window_start: '2026-10-21 12:00:00.000', window_end: '2026-11-20 12:00:00.000' });
  });

  it('uses the same post-deployment start for events and active-user denominator', async () => {
    const queryEvents = jest.fn().mockResolvedValue([eventCounts]);
    const metric = await getFollowUnfollowRates(now, {
      readTrackingStart: async () => new Date('2026-11-19T00:00:00.000Z'),
      queryEvents,
    });
    expect(metric.partialCoverage).toBe(true);
    expect(metric.window.start).toBe('2026-11-19T00:00:00.000Z');
    expect(queryEvents.mock.calls[0][1].window_start).toBe('2026-11-19 00:00:00.000');
  });

  it('does not invent a zero rate before activation or with no active users', async () => {
    const notArmed = await getFollowUnfollowRates(now, {
      readTrackingStart: async () => null,
      queryEvents: jest.fn(),
    });
    expect(notArmed).toMatchObject({ available: false, status: 'not_armed' });

    const empty = await getFollowUnfollowRates(now, {
      readTrackingStart: async () => new Date('2026-10-01T00:00:00.000Z'),
      queryEvents: async () => [
        { active_users: 0, channel_added: 0, channel_removed: 0, business_page_added: 0, business_page_removed: 0 },
      ],
    });
    expect(empty).toMatchObject({ available: true, status: 'ready', followsPer100ActiveUsers: null });
  });

  it('marks malformed or inconsistent counts unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const base = {
        readTrackingStart: async () => new Date('2026-10-01T00:00:00.000Z'),
      };
      expect(
        await getFollowUnfollowRates(now, { ...base, queryEvents: async () => [{ ...eventCounts, active_users: 0 }] }),
      ).toMatchObject({
        available: false,
        status: 'unavailable',
      });
      expect(
        await getFollowUnfollowRates(now, {
          ...base,
          queryEvents: async () => [{ ...eventCounts, channel_added: '-1' }],
        }),
      ).toMatchObject({ available: false, status: 'unavailable' });
    } finally {
      log.mockRestore();
    }
  });
});
