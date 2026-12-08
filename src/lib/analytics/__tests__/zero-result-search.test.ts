import { getZeroResultSearchMetric } from '@/lib/analytics/zero-result-search';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-10-20T12:00:00.000Z');

describe('zero-result search rate', () => {
  it('counts unique search events from both tracked search surfaces', async () => {
    const run = jest.fn().mockResolvedValue([{ total_searches: '40', zero_result_searches: '10' }]);
    const result = await getZeroResultSearchMetric(now, run);

    expect(result).toMatchObject({
      available: true,
      periodDays: 30,
      totalSearches: 40,
      zeroResultSearches: 10,
      zeroResultRate: 0.25,
      window: { start: '2026-09-20T12:00:00.000Z', end: '2026-10-20T12:00:00.000Z' },
    });
    const [query, params] = run.mock.calls[0];
    expect(query).toContain('uniqExact(event_id)');
    expect(query).toContain('uniqExactIf(event_id');
    expect(query).toContain("'channels_page', 'feed_channels_page'");
    expect(query).toContain("match(JSONExtractRaw(properties, 'result_count'), '^[0-9]+$')");
    expect(params).toEqual({ window_start: '2026-09-20 12:00:00.000', window_end: '2026-10-20 12:00:00.000' });
  });

  it('keeps a valid empty window distinct from an unavailable query', async () => {
    const empty = await getZeroResultSearchMetric(now, async () => [{ total_searches: 0, zero_result_searches: 0 }]);
    expect(empty).toMatchObject({ available: true, totalSearches: 0, zeroResultRate: null });

    const unavailable = await getZeroResultSearchMetric(now);
    expect(unavailable).toMatchObject({ available: false, totalSearches: 0, zeroResultRate: null });
  });

  it('rejects inconsistent or malformed counts', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const tooMany = await getZeroResultSearchMetric(now, async () => [
        { total_searches: 2, zero_result_searches: 3 },
      ]);
      const malformed = await getZeroResultSearchMetric(now, async () => [
        { total_searches: '-1', zero_result_searches: 0 },
      ]);
      expect(tooMany.available).toBe(false);
      expect(malformed.available).toBe(false);
    } finally {
      errorLog.mockRestore();
    }
  });
});
