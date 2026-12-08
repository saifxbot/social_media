jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }), { virtual: true });
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }), { virtual: true });

const { crashFreeSessionsQueryForTest, getCrashFreeSessionsMetric } =
  require('@/lib/analytics/crash-free-sessions') as typeof import('@/lib/analytics/crash-free-sessions');

const now = new Date('2026-10-29T12:00:00.000Z');
const armed = new Date('2026-10-25T12:00:00.000Z');

describe('Crash-Free Sessions', () => {
  it('uses post-deploy session starts and distinct crash-attributed sessions', async () => {
    const readCounts = jest.fn().mockResolvedValue([{ total_sessions: '10', crashed_sessions: '2' }]);
    const metric = await getCrashFreeSessionsMetric(now, { readStart: async () => armed, readCounts });
    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      totalSessions: 10,
      crashedSessions: 2,
      crashFreeSessions: 8,
      crashFreeRate: 0.8,
      window: { start: armed.toISOString(), end: now.toISOString() },
    });
    expect(readCounts).toHaveBeenCalledWith(armed, now);
    const query = crashFreeSessionsQueryForTest(armed, now);
    expect(query).toContain("event_name = 'SessionStarted'");
    expect(query).toContain("event_name = 'SessionCrashRecorded'");
    expect(query.match(/platform = 'web'/g)).toHaveLength(2);
    expect(query).toContain("JSONExtractString(properties, 'session_instance_id')");
    expect(query).toContain('LEFT JOIN crashes USING (instance_id)');
    expect(query).toContain('crashes.crashed_at >= starts.started_at');
  });

  it('keeps unarmed, empty, and unavailable cohorts distinct', async () => {
    const emptyCounts = async () => [{ total_sessions: 0, crashed_sessions: 0 }];
    expect(
      await getCrashFreeSessionsMetric(now, { readStart: async () => null, readCounts: emptyCounts }),
    ).toMatchObject({
      status: 'not_armed',
      available: false,
    });
    expect(
      await getCrashFreeSessionsMetric(now, { readStart: async () => armed, readCounts: emptyCounts }),
    ).toMatchObject({
      status: 'ready',
      available: true,
      crashFreeRate: null,
    });
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(
        await getCrashFreeSessionsMetric(now, {
          readStart: async () => armed,
          readCounts: async () => [{ total_sessions: 1, crashed_sessions: 2 }],
        }),
      ).toMatchObject({ status: 'unavailable', available: false });
    } finally {
      error.mockRestore();
    }
  });
});
