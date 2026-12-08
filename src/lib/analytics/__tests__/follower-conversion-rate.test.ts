jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    analyticsMetricTracking: { findUnique: jest.fn() },
  },
}));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

import { getFollowerConversionRateMetric } from '../follower-conversion-rate';

const now = new Date('2026-10-28T12:00:00.000Z');
const armed = new Date('2026-09-01T00:00:00.000Z');
const counts = { eligible_pairs: '100', converted_pairs: '12' };
const deps = (rows = [counts], start: Date | null = armed) => ({
  readStart: jest.fn(async () => start),
  readCounts: jest.fn(async () => rows),
});

describe('Follower Conversion Rate', () => {
  it('uses a mature 30-day viewer cohort and 7-day follow outcome', async () => {
    const d = deps();
    const result = await getFollowerConversionRateMetric(now, d);
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      cohortDays: 30,
      followWindowDays: 7,
      eligibleViewerCreatorPairs: 100,
      convertedViewerCreatorPairs: 12,
      followerConversionRate: 0.12,
      partialCoverage: false,
    });
    expect(d.readCounts).toHaveBeenCalledWith(
      new Date('2026-09-21T12:00:00.000Z'),
      new Date('2026-10-21T12:00:00.000Z'),
      now,
    );
  });

  it('waits seven days for a complete conversion window', async () => {
    const d = deps([counts], new Date('2026-10-25T00:00:00.000Z'));
    const result = await getFollowerConversionRateMetric(now, d);
    expect(result).toMatchObject({ available: false, status: 'collecting' });
    expect(d.readCounts).not.toHaveBeenCalled();
  });

  it('keeps empty, unarmed, and inconsistent cohorts distinct', async () => {
    expect(
      await getFollowerConversionRateMetric(now, deps([{ eligible_pairs: '0', converted_pairs: '0' }])),
    ).toMatchObject({ available: true, status: 'ready', followerConversionRate: null });
    expect(await getFollowerConversionRateMetric(now, deps([counts], null))).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(
      await getFollowerConversionRateMetric(now, deps([{ eligible_pairs: '2', converted_pairs: '3' }])),
    ).toMatchObject({ available: false, status: 'unavailable' });
  });

  it('matches only server-verified non-follower views to successful channel subscriptions', async () => {
    const prisma = require('@/lib/prisma/prisma').default;
    const { getClickHouseClient } = require('@/lib/clickhouse');
    const query = jest.fn().mockResolvedValue({ json: async () => [counts] });
    prisma.analyticsMetricTracking.findUnique.mockResolvedValue({ startedAt: armed });
    getClickHouseClient.mockReturnValue({ query });
    await getFollowerConversionRateMetric(now);
    const sql = query.mock.calls[0][0].query as string;
    expect(sql).toContain("event_name = 'QualifiedNonFollowerView'");
    expect(sql).toContain("metric_source') = 'server_verified'");
    expect(sql).toContain("event_name = 'SubscriptionAdded'");
    expect(sql).toContain("metric_source') = 'server_success'");
    expect(sql).toContain('GROUP BY uid, cid');
    expect(sql).toContain('INTERVAL 7 DAY');
  });
});
