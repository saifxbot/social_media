import { getReachConcentrationMetric } from '@/lib/analytics/reach-concentration';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-11-23T12:00:00.000Z');
const trackingStart = new Date('2026-10-01T00:00:00.000Z');
const armed = (
  runQuery: (
    query: string,
    params: Record<string, unknown>,
  ) => Promise<Array<{ creator_id: string; qualified_views: string | number }>>,
) => ({
  readTrackingStart: async () => trackingStart,
  runQuery,
});

describe('Reach Concentration (Top 1/5/10%)', () => {
  it('uses distinct qualified playback IDs and one unambiguous creator attribution', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ creator_id: 'creator-1', qualified_views: '7' }]);
    const metric = await getReachConcentrationMetric(now, armed(runQuery));

    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: false,
      periodDays: 30,
      creatorsWithQualifiedViews: 1,
      attributedQualifiedViews: 7,
      top1PercentShare: 1,
      top5PercentShare: 1,
      top10PercentShare: 1,
      window: { start: '2026-10-24T12:00:00.000Z', end: now.toISOString() },
    });
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("event_name = 'QualifiedView'");
    expect(query).toContain("JSONExtractString(properties, 'playback_id')");
    expect(query).toContain("JSONExtractUInt(properties, 'metric_version') = 1");
    expect(query).toContain('GROUP BY playback_id');
    expect(query).toContain('HAVING creator_ids = 1');
    expect(params).toEqual({ window_start: '2026-10-24 12:00:00.000', window_end: '2026-11-23 12:00:00.000' });
  });

  it('ranks creators by qualified views and uses ceil for top-tier sizes', async () => {
    const rows = Array.from({ length: 100 }, (_, index) => ({
      creator_id: `creator-${index + 1}`,
      qualified_views: index + 1,
    }));
    const metric = await getReachConcentrationMetric(
      now,
      armed(async () => rows),
    );
    expect(metric).toMatchObject({
      available: true,
      creatorsWithQualifiedViews: 100,
      attributedQualifiedViews: 5050,
      top1PercentShare: 0.0198,
      top5PercentShare: 0.097,
      top10PercentShare: 0.1891,
    });
  });

  it('keeps an empty but valid cohort distinct from unavailable ClickHouse', async () => {
    await expect(
      getReachConcentrationMetric(
        now,
        armed(async () => []),
      ),
    ).resolves.toMatchObject({
      available: true,
      creatorsWithQualifiedViews: 0,
      attributedQualifiedViews: 0,
      top1PercentShare: null,
    });
    await expect(getReachConcentrationMetric(now, { readTrackingStart: async () => null })).resolves.toMatchObject({
      available: false,
      status: 'not_armed',
    });
    await expect(
      getReachConcentrationMetric(now, { readTrackingStart: async () => trackingStart }),
    ).resolves.toMatchObject({
      available: false,
      status: 'unavailable',
    });
  });

  it('marks malformed counts, duplicated creators, and query failures unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const rows of [
        [{ creator_id: 'creator-1', qualified_views: -1 }],
        [{ creator_id: '', qualified_views: 1 }],
        [
          { creator_id: 'creator-1', qualified_views: 1 },
          { creator_id: 'creator-1', qualified_views: 2 },
        ],
      ]) {
        await expect(
          getReachConcentrationMetric(
            now,
            armed(async () => rows),
          ),
        ).resolves.toMatchObject({ available: false });
      }
      await expect(
        getReachConcentrationMetric(
          now,
          armed(async () => {
            throw new Error('ClickHouse unavailable');
          }),
        ),
      ).resolves.toMatchObject({ available: false });
    } finally {
      log.mockRestore();
    }
  });

  it('uses the post-deployment start and flags partial 30-day coverage', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ creator_id: 'creator-1', qualified_views: 2 }]);
    const metric = await getReachConcentrationMetric(now, {
      readTrackingStart: async () => new Date('2026-11-20T00:00:00.000Z'),
      runQuery,
    });
    expect(metric).toMatchObject({
      available: true,
      partialCoverage: true,
      window: { start: '2026-11-20T00:00:00.000Z' },
    });
    expect(runQuery.mock.calls[0][1].window_start).toBe('2026-11-20 00:00:00.000');
  });
});
