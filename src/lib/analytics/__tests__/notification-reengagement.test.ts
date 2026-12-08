jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }), { virtual: true });
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }), { virtual: true });

const { getNotificationReengagementMetric, notificationReengagementQueryForTest } =
  require('@/lib/analytics/notification-reengagement') as typeof import('@/lib/analytics/notification-reengagement');

const now = new Date('2026-10-29T12:30:00.000Z');
const armed = new Date('2026-10-01T00:00:00.000Z');

function dependencies(overrides: Record<string, unknown> = {}) {
  return {
    readStart: async () => armed,
    countDeliveries: async () => 3,
    readEligibleDeliveries: async () => [
      { id: 10, sourceUserId: 'sender', targetUserId: 'user-a', createdAt: new Date('2026-10-10T00:00:00Z') },
      { id: 11, sourceUserId: 'sender', targetUserId: 'user-b', createdAt: new Date('2026-10-11T00:00:00Z') },
      { id: 12, sourceUserId: 'sender', targetUserId: 'user-c', createdAt: new Date('2026-10-12T00:00:00Z') },
    ],
    readOpenOutcomes: async () => [
      { notification_id: 10, user_id: 'user-a', opened_at: '2026-10-10 02:00:00.000', reengaged: 1 },
      { notification_id: 10, user_id: 'user-a', opened_at: '2026-10-10 03:00:00.000', reengaged: 0 },
      { notification_id: 11, user_id: 'user-b', opened_at: '2026-10-12 00:00:00.000', reengaged: 0 },
      { notification_id: 12, user_id: 'wrong-user', opened_at: '2026-10-12 01:00:00.000', reengaged: 1 },
    ],
    ...overrides,
  };
}

describe('Notification Open & Re-Engagement', () => {
  it('matches delivered IDs and recipients, deduplicates opens, and counts same-session outcomes', async () => {
    const metric = await getNotificationReengagementMetric(now, dependencies());
    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      deliveredNotifications: 3,
      openedNotifications: 2,
      reengagedNotifications: 1,
      openRate: 0.6667,
      reengagementRate: 0.5,
    });
    const query = notificationReengagementQueryForTest(armed, new Date('2026-10-22T12:00:00Z'));
    expect(query).toContain("event_name = 'NotificationOpened'");
    expect(query).toContain("'QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated'");
    expect(query).toContain('o.sid = a.sid');
    expect(query).toContain('INTERVAL 30 MINUTE');
  });

  it('distinguishes not armed, collecting, and empty mature cohorts', async () => {
    expect(await getNotificationReengagementMetric(now, dependencies({ readStart: async () => null }))).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(
      await getNotificationReengagementMetric(
        now,
        dependencies({ readStart: async () => new Date('2026-10-28T00:00:00Z') }),
      ),
    ).toMatchObject({ available: false, status: 'collecting' });
    expect(
      await getNotificationReengagementMetric(
        now,
        dependencies({
          countDeliveries: async () => 0,
          readEligibleDeliveries: async () => [],
          readOpenOutcomes: async () => [],
        }),
      ),
    ).toMatchObject({ available: true, status: 'ready', openRate: null, reengagementRate: null });
  });

  it('rejects impossible counts and invalid open outcomes', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    try {
      expect(
        await getNotificationReengagementMetric(now, dependencies({ countDeliveries: async () => 1 })),
      ).toMatchObject({
        available: false,
        status: 'unavailable',
      });
      expect(
        await getNotificationReengagementMetric(
          now,
          dependencies({
            readOpenOutcomes: async () => [{ notification_id: 10, user_id: 'user-a', opened_at: 'bad', reengaged: 1 }],
          }),
        ),
      ).toMatchObject({ available: false, status: 'unavailable' });
    } finally {
      error.mockRestore();
    }
  });
});
