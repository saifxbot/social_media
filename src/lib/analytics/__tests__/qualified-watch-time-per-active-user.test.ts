jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { QualifiedViewAccumulator } from '@/lib/analytics/qualified-view-accumulator';
import { QualifiedWatchTimeReporter } from '@/lib/analytics/qualified-watch-time-reporter';
import { getQualifiedWatchTimePerActiveUser } from '@/lib/analytics/qualified-watch-time-per-active-user';

const now = new Date('2026-11-23T12:00:00.000Z');
const armedAt = new Date('2026-11-01T00:00:00.000Z');
const runQuery = jest.fn();
const dependencies = { readTrackingStart: async () => armedAt, runQuery };

describe('Qualified Watch Time per Active User', () => {
  beforeEach(() => runQuery.mockReset());

  it('keeps counting after the single qualified-view threshold, excluding inactive time', () => {
    const accumulator = new QualifiedViewAccumulator();
    for (let i = 0; i < 5; i++) expect(accumulator.tick(500, true)).toBe(false);
    expect(accumulator.tick(500, true)).toBe(true);
    expect(accumulator.tick(20000, false)).toBe(false);
    expect(accumulator.tick(500, true)).toBe(false);
    expect(accumulator.watchedMs).toBe(3500);
  });

  it('reports at qualification, every 5s, and when interrupted without duplicate totals', () => {
    const reporter = new QualifiedWatchTimeReporter();
    expect(reporter.shouldReport(2999)).toBe(false);
    expect(reporter.shouldReport(3000)).toBe(true);
    expect(reporter.shouldReport(5000)).toBe(false);
    expect(reporter.shouldReport(5000, true)).toBe(true);
    expect(reporter.shouldReport(5000, true)).toBe(false);
    expect(reporter.shouldReport(10000)).toBe(true);
    expect(reporter.shouldReport(Number.NaN, true)).toBe(false);
  });

  it('uses deduplicated cumulative playback totals and all signed-in active users in the same window', async () => {
    runQuery.mockResolvedValue([{ qualified_watch_ms: '15000', qualified_playbacks: '2', active_users: '3' }]);
    const result = await getQualifiedWatchTimePerActiveUser(now, dependencies);
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      qualifiedPlaybacks: 2,
      activeUsers: 3,
      totalQualifiedWatchSeconds: 15,
      secondsPerActiveUser: 5,
      window: { start: armedAt.toISOString(), end: now.toISOString() },
    });
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("event_name = 'QualifiedWatchTime'");
    expect(query).toContain("max(JSONExtractUInt(properties, 'active_watch_ms'))");
    expect(query).toContain('HAVING attributed_users = 1 AND attributed_content = 1');
    expect(query).toContain('uniqExactIf(ifNull(user_id');
    expect(query.match(/platform = 'web'/g)).toHaveLength(2);
    expect(params.window_start).toBe('2026-11-01 00:00:00.000');
  });

  it('keeps an empty valid cohort distinct from unavailable data', async () => {
    runQuery.mockResolvedValue([{ qualified_watch_ms: 0, qualified_playbacks: 0, active_users: 0 }]);
    expect(await getQualifiedWatchTimePerActiveUser(now, dependencies)).toMatchObject({
      available: true,
      secondsPerActiveUser: null,
    });
    expect(await getQualifiedWatchTimePerActiveUser(now, { readTrackingStart: async () => null })).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(await getQualifiedWatchTimePerActiveUser(now, { readTrackingStart: async () => armedAt })).toMatchObject({
      available: false,
      status: 'unavailable',
    });
  });

  it('rejects malformed totals or watch time without active users', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      for (const row of [
        { qualified_watch_ms: -1, qualified_playbacks: 0, active_users: 2 },
        { qualified_watch_ms: 1000, qualified_playbacks: 1, active_users: 2 },
        { qualified_watch_ms: 5000, qualified_playbacks: 1, active_users: 0 },
      ]) {
        runQuery.mockResolvedValueOnce([row]);
        expect(await getQualifiedWatchTimePerActiveUser(now, dependencies)).toMatchObject({
          available: false,
          status: 'unavailable',
        });
      }
    } finally {
      log.mockRestore();
    }
  });
});
