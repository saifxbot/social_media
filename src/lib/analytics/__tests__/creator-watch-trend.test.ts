import { buildCreatorWatchTrend, creatorWatchWindow } from '../creator-watch-trend';

describe('Creator watch-time trend', () => {
  const now = new Date('2026-11-01T14:30:00.000Z');

  it('uses 30 UTC calendar dates including today and sums channel and daily watch seconds', () => {
    const { start, end } = creatorWatchWindow(now);
    expect(start.toISOString()).toBe('2026-10-03T00:00:00.000Z');
    expect(end.toISOString()).toBe('2026-11-02T00:00:00.000Z');

    const result = buildCreatorWatchTrend(
      [
        { channel_id: 1, date: '2026-10-03', watch_seconds: BigInt(3600) },
        { channel_id: 1, date: '2026-11-01', watch_seconds: BigInt(1800) },
        { channel_id: 2, date: '2026-11-01', watch_seconds: BigInt(7200) },
      ],
      now,
    );
    expect(result.watchTimeTrend).toHaveLength(30);
    expect(result.watchTimeTrend[0]).toEqual({ date: '2026-10-03', watchSeconds: 3600 });
    expect(result.watchTimeTrend.at(-1)).toEqual({ date: '2026-11-01', watchSeconds: 9000 });
    expect(result.watchTimeTrend[1].watchSeconds).toBe(0);
    expect(result.secondsByChannel.get(1)).toBe(5400);
    expect(result.secondsByChannel.get(2)).toBe(7200);
  });

  it('rejects out-of-window, negative and unsafe counts instead of graphing them', () => {
    expect(() =>
      buildCreatorWatchTrend([{ channel_id: 1, date: '2026-10-02', watch_seconds: BigInt(1) }], now),
    ).toThrow();
    expect(() =>
      buildCreatorWatchTrend([{ channel_id: 1, date: '2026-10-03', watch_seconds: BigInt(-1) }], now),
    ).toThrow();
    expect(() =>
      buildCreatorWatchTrend(
        [{ channel_id: 1, date: '2026-10-03', watch_seconds: BigInt(Number.MAX_SAFE_INTEGER) + BigInt(1) }],
        now,
      ),
    ).toThrow();
  });
});
