jest.mock('@/lib/clickhouse', () => ({
  queryClickHouse: jest.fn(),
}));

import { queryClickHouse } from '@/lib/clickhouse';
import { getVideoBehaviorMetrics } from '@/lib/analytics/video-behavior';

const queryClickHouseMock = queryClickHouse as jest.MockedFunction<typeof queryClickHouse>;

describe('getVideoBehaviorMetrics', () => {
  beforeEach(() => {
    jest.clearAllMocks();
  });

  it('returns mutually exclusive completion buckets and rewatch rate', async () => {
    queryClickHouseMock.mockResolvedValue([
      {
        eligible_plays: '100',
        rewatched_plays: '12',
        completion_0_24: '20',
        completion_25_49: '25',
        completion_50_74: '30',
        completion_75_99: '15',
        completion_100: '10',
      },
    ]);

    await expect(getVideoBehaviorMetrics()).resolves.toEqual({
      available: true,
      periodDays: 30,
      eligiblePlays: 100,
      rewatchedPlays: 12,
      rewatchRate: 0.12,
      completionDistribution: [
        { bucket: '0-24%', count: 20, rate: 0.2 },
        { bucket: '25-49%', count: 25, rate: 0.25 },
        { bucket: '50-74%', count: 30, rate: 0.3 },
        { bucket: '75-99%', count: 15, rate: 0.15 },
        { bucket: '100%', count: 10, rate: 0.1 },
      ],
    });

    expect(queryClickHouseMock).toHaveBeenCalledTimes(1);
    const query = queryClickHouseMock.mock.calls[0][0];
    expect(query).toContain("event_name = 'VideoPlayStarted'");
    expect(query).toContain("event_name = 'VideoProgressReached'");
    expect(query).toContain("event_name = 'VideoRewatched'");
    expect(query).toContain("now64(3, 'UTC') - INTERVAL 30 DAY");
  });

  it('returns an available empty result when there are no eligible plays', async () => {
    queryClickHouseMock.mockResolvedValue([
      {
        eligible_plays: 0,
        rewatched_plays: 0,
        completion_0_24: 0,
        completion_25_49: 0,
        completion_50_74: 0,
        completion_75_99: 0,
        completion_100: 0,
      },
    ]);

    const result = await getVideoBehaviorMetrics();

    expect(result.available).toBe(true);
    expect(result.eligiblePlays).toBe(0);
    expect(result.rewatchRate).toBeNull();
    expect(result.completionDistribution.every((item) => item.rate === 0)).toBe(true);
  });

  it('marks the metric unavailable when ClickHouse cannot return a row', async () => {
    queryClickHouseMock.mockResolvedValue([]);

    const result = await getVideoBehaviorMetrics();

    expect(result.available).toBe(false);
    expect(result.rewatchRate).toBeNull();
    expect(result.completionDistribution).toHaveLength(5);
  });

  it('does not allow malformed counts or a rewatch numerator above the denominator', async () => {
    queryClickHouseMock.mockResolvedValue([
      {
        eligible_plays: '5',
        rewatched_plays: '9',
        completion_0_24: '-1',
        completion_25_49: 'not-a-number',
        completion_50_74: '3',
        completion_75_99: '1',
        completion_100: '1',
      },
    ]);

    const result = await getVideoBehaviorMetrics();

    expect(result.rewatchedPlays).toBe(5);
    expect(result.rewatchRate).toBe(1);
    expect(result.completionDistribution[0].count).toBe(0);
    expect(result.completionDistribution[1].count).toBe(0);
  });
});
