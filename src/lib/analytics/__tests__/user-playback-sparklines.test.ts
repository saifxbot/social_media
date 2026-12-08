import { getClickHouseClient } from '@/lib/clickhouse';
import { getUserPlaybackSparklines } from '../user-playback-sparklines';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

const mockClient = getClickHouseClient as jest.Mock;

describe('User 360 playback sparklines', () => {
  const since = new Date('2026-11-01T00:00:00.000Z');
  const until = new Date('2026-11-28T12:00:00.000Z');

  beforeEach(() => jest.clearAllMocks());

  test('uses dated real plays and does not invent values on days without plays', async () => {
    const query = jest.fn().mockResolvedValue({
      json: async () => [
        { date: '2026-11-01', category: 'A', watched_sec: 5, duration_sec: 10, completion_pct: 0 },
        { date: '2026-11-01', category: 'B', watched_sec: 5, duration_sec: 5, completion_pct: 0 },
      ],
    });
    mockClient.mockReturnValue({ query });
    const result = await getUserPlaybackSparklines('user-1', since, until);
    expect(query).toHaveBeenCalledWith(
      expect.objectContaining({ query_params: expect.objectContaining({ userId: 'user-1' }) }),
    );
    expect(result?.watchCompletion[0]).toEqual({ date: '2026-11-01', value: 75 });
    expect(result?.contentDiversity[0]).toEqual({ date: '2026-11-01', value: 1 });
    expect(result?.watchCompletion[1].value).toBeNull();
    expect(result?.contentDiversity[1].value).toBeNull();
  });

  test('keeps ClickHouse unavailable distinct from a zero trend', async () => {
    mockClient.mockReturnValue(null);
    expect(await getUserPlaybackSparklines('user-1', since, until)).toBeNull();
  });
});
