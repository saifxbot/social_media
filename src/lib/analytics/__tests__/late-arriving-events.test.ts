import { getLateArrivingEventsMetric } from '@/lib/analytics/late-arriving-events';

describe('Late-Arriving Event Rate', () => {
  const now = new Date('2026-10-20T12:00:00.000Z');

  it('uses a rolling seven-day ingestion cohort and a strict 24-hour threshold', async () => {
    const runQuery = jest
      .fn()
      .mockResolvedValue([{ total_events: '200', late_events: '12', future_timestamp_events: '3' }]);

    await expect(getLateArrivingEventsMetric(now, runQuery)).resolves.toEqual({
      available: true,
      periodDays: 7,
      completenessHours: 24,
      totalEvents: 200,
      lateEvents: 12,
      lateArrivalRate: 0.06,
      futureTimestampEvents: 3,
      window: { start: '2026-10-13T12:00:00.000Z', end: '2026-10-20T12:00:00.000Z' },
    });
    expect(runQuery.mock.calls[0][0]).toContain('countIf(arrival_delay_ms > 86400000)');
    expect(runQuery.mock.calls[0][0]).toContain('countIf(arrival_delay_ms < -1000)');
    expect(runQuery.mock.calls[0][0]).toContain('toInt64(toUnixTimestamp(ingestion_time)) * 1000');
    expect(runQuery.mock.calls[0][1]).toEqual({
      window_start: '2026-10-13 12:00:00',
      window_end: '2026-10-20 12:00:00',
    });
  });

  it('marks an empty but valid cohort available without inventing a zero rate', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ total_events: 0, late_events: 0, future_timestamp_events: 0 }]);
    const result = await getLateArrivingEventsMetric(now, runQuery);
    expect(result.available).toBe(true);
    expect(result.lateArrivalRate).toBeNull();
  });

  it('distinguishes unavailable ClickHouse from a true zero-late cohort', async () => {
    const valid = jest.fn().mockResolvedValue([{ total_events: 10, late_events: 0, future_timestamp_events: 0 }]);
    expect((await getLateArrivingEventsMetric(now, valid)).lateArrivalRate).toBe(0);
    expect((await getLateArrivingEventsMetric(now, jest.fn().mockResolvedValue([]))).available).toBe(false);
  });

  it('rejects impossible counts and query failures', async () => {
    const impossible = jest.fn().mockResolvedValue([{ total_events: 10, late_events: 8, future_timestamp_events: 3 }]);
    expect((await getLateArrivingEventsMetric(now, impossible)).available).toBe(false);
    const invalid = jest.fn().mockResolvedValue([{ total_events: '-1', late_events: 0, future_timestamp_events: 0 }]);
    expect((await getLateArrivingEventsMetric(now, invalid)).available).toBe(false);
    expect((await getLateArrivingEventsMetric(now, jest.fn().mockRejectedValue(new Error('down')))).available).toBe(
      false,
    );
  });
});
