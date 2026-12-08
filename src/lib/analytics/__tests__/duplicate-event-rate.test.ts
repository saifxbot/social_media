import { getDuplicateEventRate } from '@/lib/analytics/duplicate-event-rate';

describe('Duplicate Event Rate', () => {
  const now = new Date('2026-10-21T12:00:00.000Z');

  it('counts extra rows per event ID in a rolling seven-day ingestion window', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ total_events: '200', duplicate_events: '12' }]);

    await expect(getDuplicateEventRate(now, runQuery)).resolves.toEqual({
      available: true,
      periodDays: 7,
      totalEvents: 200,
      duplicateEvents: 12,
      duplicateRate: 0.06,
      window: { start: '2026-10-14T12:00:00.000Z', end: '2026-10-21T12:00:00.000Z' },
    });
    expect(runQuery.mock.calls[0][0]).toContain('count() - uniqExact(event_id) AS duplicate_events');
    expect(runQuery.mock.calls[0][0]).toContain('FROM analytics.events');
    expect(runQuery.mock.calls[0][0]).toContain('ingestion_time >= {window_start:DateTime}');
    expect(runQuery.mock.calls[0][0]).toContain('ingestion_time < {window_end:DateTime}');
    expect(runQuery.mock.calls[0][1]).toEqual({
      window_start: '2026-10-14 12:00:00',
      window_end: '2026-10-21 12:00:00',
    });
  });

  it('distinguishes a valid zero-duplicate cohort from an empty cohort', async () => {
    const noDuplicates = jest.fn().mockResolvedValue([{ total_events: 50, duplicate_events: 0 }]);
    expect((await getDuplicateEventRate(now, noDuplicates)).duplicateRate).toBe(0);

    const noEvents = jest.fn().mockResolvedValue([{ total_events: 0, duplicate_events: 0 }]);
    const empty = await getDuplicateEventRate(now, noEvents);
    expect(empty.available).toBe(true);
    expect(empty.duplicateRate).toBeNull();
  });

  it('marks a missing or failed ClickHouse result unavailable', async () => {
    expect((await getDuplicateEventRate(now, jest.fn().mockResolvedValue([]))).available).toBe(false);
    expect((await getDuplicateEventRate(now, jest.fn().mockRejectedValue(new Error('down')))).available).toBe(false);
  });

  it.each([
    { total_events: 10, duplicate_events: 11 },
    { total_events: -1, duplicate_events: 0 },
    { total_events: 10.5, duplicate_events: 1 },
    { total_events: '', duplicate_events: 0 },
    { total_events: null, duplicate_events: 0 },
    { total_events: 10, duplicate_events: 'NaN' },
  ])('rejects malformed or impossible counts: %p', async (row) => {
    const result = await getDuplicateEventRate(now, jest.fn().mockResolvedValue([row]));
    expect(result.available).toBe(false);
    expect(result.duplicateRate).toBeNull();
  });
});
