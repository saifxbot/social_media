import { getEngagedSessionRate } from '@/lib/analytics/engaged-session-rate';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-10-21T12:00:00.000Z');

describe('Engaged Session Rate', () => {
  it('uses distinct session instances and confirmed actions in a rolling 30-day window', async () => {
    const run = jest.fn().mockResolvedValue([{ total_sessions: '8', engaged_sessions: '3' }]);
    const metric = await getEngagedSessionRate(now, run);
    expect(metric).toMatchObject({
      available: true,
      totalSessions: 8,
      engagedSessions: 3,
      engagedSessionRate: 0.375,
      window: { start: '2026-09-21T12:00:00.000Z', end: '2026-10-21T12:00:00.000Z' },
    });
    const [query, params] = run.mock.calls[0];
    expect(query).toContain("event_name = 'SessionStarted'");
    expect(query).toContain("'QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated'");
    expect(query).toContain("JSONExtractString(properties, 'session_instance_id')");
    expect(query).not.toContain('session_id AS instance_id');
    expect(query).toContain('LEFT JOIN actions USING (instance_id)');
    expect(query).toContain('actions.first_action_at >= starts.started_at');
    expect(params).toEqual({ window_start: '2026-09-21 12:00:00.000', window_end: '2026-10-21 12:00:00.000' });
  });

  it('keeps a valid empty instrumented cohort distinct from unavailable', async () => {
    expect(await getEngagedSessionRate(now, async () => [{ total_sessions: 0, engaged_sessions: 0 }])).toMatchObject({
      available: true,
      engagedSessionRate: null,
    });
    expect(await getEngagedSessionRate(now)).toMatchObject({ available: false, engagedSessionRate: null });
  });

  it('rejects impossible counts and query failures', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      expect(await getEngagedSessionRate(now, async () => [{ total_sessions: 1, engaged_sessions: 2 }])).toMatchObject({
        available: false,
      });
      expect(await getEngagedSessionRate(now, async () => [{ total_sessions: -1, engaged_sessions: 0 }])).toMatchObject(
        { available: false },
      );
      expect(
        await getEngagedSessionRate(now, async () => {
          throw new Error('down');
        }),
      ).toMatchObject({
        available: false,
      });
    } finally {
      log.mockRestore();
    }
  });
});
