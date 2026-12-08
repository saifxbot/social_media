import { getRequiredFieldCompleteness } from '@/lib/analytics/required-field-completeness';

describe('Required-Field Completeness', () => {
  const now = new Date('2026-10-21T12:00:00.000Z');

  const completeRow = {
    total_events: '200',
    complete_events: '196',
    missing_event_name: '1',
    missing_session_id: '3',
    missing_device_type: '1',
    missing_platform: '0',
  };

  it('counts complete persisted events and reports missing fields separately', async () => {
    const runQuery = jest.fn().mockResolvedValue([completeRow]);
    const result = await getRequiredFieldCompleteness(now, runQuery);

    expect(result).toMatchObject({
      available: true,
      periodDays: 7,
      totalEvents: 200,
      completeEvents: 196,
      incompleteEvents: 4,
      completenessRate: 0.98,
      missingFields: { eventName: 1, sessionId: 3, deviceType: 1, platform: 0 },
      window: { start: '2026-10-14T12:00:00.000Z', end: now.toISOString() },
    });
    expect(runQuery).toHaveBeenCalledWith(expect.stringContaining('FROM analytics.events'), {
      window_start: '2026-10-14 12:00:00',
      window_end: '2026-10-21 12:00:00',
    });
  });

  it('uses a half-open ingestion window and rejects whitespace-only required strings', async () => {
    const runQuery = jest.fn().mockResolvedValue([completeRow]);
    await getRequiredFieldCompleteness(now, runQuery);
    const query = runQuery.mock.calls[0][0] as string;

    expect(query).toContain('ingestion_time >= {window_start:DateTime}');
    expect(query).toContain('ingestion_time < {window_end:DateTime}');
    for (const field of ['event_name', 'session_id', 'device_type', 'platform']) {
      expect(query).toContain(`length(trimBoth(${field})) > 0`);
    }
  });

  it('keeps a valid empty cohort available without inventing a zero rate', async () => {
    const runQuery = jest.fn().mockResolvedValue([
      {
        total_events: 0,
        complete_events: 0,
        missing_event_name: 0,
        missing_session_id: 0,
        missing_device_type: 0,
        missing_platform: 0,
      },
    ]);
    expect(await getRequiredFieldCompleteness(now, runQuery)).toMatchObject({
      available: true,
      totalEvents: 0,
      completenessRate: null,
    });
  });

  it('reports zero missing fields as a real 100% result when events exist', async () => {
    const runQuery = jest.fn().mockResolvedValue([
      {
        total_events: 10,
        complete_events: 10,
        missing_event_name: 0,
        missing_session_id: 0,
        missing_device_type: 0,
        missing_platform: 0,
      },
    ]);
    expect(await getRequiredFieldCompleteness(now, runQuery)).toMatchObject({
      available: true,
      completenessRate: 1,
    });
  });

  it('marks a missing or inconsistent query result unavailable', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const runQuery = jest
      .fn()
      .mockResolvedValueOnce([])
      .mockResolvedValueOnce([{ ...completeRow, complete_events: '201' }])
      .mockResolvedValueOnce([{ ...completeRow, missing_session_id: '0' }])
      .mockResolvedValueOnce([{ ...completeRow, missing_session_id: '-1' }]);

    try {
      for (let i = 0; i < 4; i++) {
        expect((await getRequiredFieldCompleteness(now, runQuery)).available).toBe(false);
      }
    } finally {
      errorLog.mockRestore();
    }
  });

  it('does not mistake an unavailable ClickHouse query for complete data', async () => {
    const runQuery = jest.fn().mockRejectedValue(new Error('down'));
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      const result = await getRequiredFieldCompleteness(now, runQuery);
      expect(result.available).toBe(false);
      expect(result.completenessRate).toBeNull();
    } finally {
      errorLog.mockRestore();
    }
  });
});
