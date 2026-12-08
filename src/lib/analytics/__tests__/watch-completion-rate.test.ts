jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { WatchCompletionTracker } from '@/lib/analytics/watch-completion-tracker';
import { getWatchCompletionRateMetric } from '@/lib/analytics/watch-completion-rate';

describe('Watch Completion Rate', () => {
  it('counts each play attempt once, including an ended fallback and replay', () => {
    let next = 0;
    const tracker = new WatchCompletionTracker(() => `play-${++next}`);
    expect(tracker.start()).toBe('play-1');
    expect(tracker.start()).toBeNull(); // resume
    expect(tracker.progress(97, 100)).toBeNull();
    expect(tracker.progress(99, 100, true)).toBeNull(); // seek in progress
    expect(tracker.progress(98, 100)).toBe('play-1');
    expect(tracker.progress(100, 100)).toBeNull();
    expect(tracker.end()).toBeNull();
    expect(tracker.start()).toBe('play-2');
    expect(tracker.progress(5, Number.NaN)).toBeNull();
    expect(tracker.end()).toBe('play-2');
    expect(tracker.start()).toBe('play-3');
  });

  it('uses matched starts and completions from the post-deploy window', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ started: '20', completed: '7' }]);
    const result = await getWatchCompletionRateMetric(new Date('2026-11-13T12:00:00Z'), {
      readTrackingStart: async () => new Date('2026-11-01T00:00:00Z'),
      runQuery,
    });
    expect(result).toMatchObject({ status: 'ready', started: 20, completed: 7, rate: 0.35, partialCoverage: true });
    expect(runQuery.mock.calls[0][0]).toContain('starts > 0 AND finishes > 0');
    expect(runQuery.mock.calls[0][1].window_start).toBe('2026-11-01 00:00:00.000');
  });

  it('keeps no plays, unarmed tracking, and invalid counts distinct', async () => {
    const now = new Date('2026-11-13T12:00:00Z');
    expect(await getWatchCompletionRateMetric(now, { readTrackingStart: async () => null })).toMatchObject({
      status: 'not_armed',
      rate: null,
    });
    const readTrackingStart = async () => new Date('2026-11-01T00:00:00Z');
    expect(
      await getWatchCompletionRateMetric(now, {
        readTrackingStart,
        runQuery: async () => [{ started: 0, completed: 0 }],
      }),
    ).toMatchObject({
      status: 'ready',
      rate: null,
    });
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(
        await getWatchCompletionRateMetric(now, {
          readTrackingStart,
          runQuery: async () => [{ started: 1, completed: 2 }],
        }),
      ).toMatchObject({
        status: 'unavailable',
        rate: null,
      });
    } finally {
      log.mockRestore();
    }
  });
});
