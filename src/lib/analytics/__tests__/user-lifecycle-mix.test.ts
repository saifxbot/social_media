jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { $queryRaw: jest.fn() },
}));

const prisma = require('@/lib/prisma/prisma').default as typeof import('@/lib/prisma/prisma').default;
const { getUserLifecycleMix } =
  require('@/lib/analytics/user-lifecycle-mix') as typeof import('@/lib/analytics/user-lifecycle-mix');
const queryRaw = prisma.$queryRaw as jest.Mock;
const now = new Date('2026-10-25T12:00:00.000Z');

describe('User Lifecycle Mix', () => {
  beforeEach(() => queryRaw.mockReset());

  it('partitions active users into new, returning and resurrected', async () => {
    queryRaw.mockResolvedValueOnce([
      {
        active_users: 10n,
        new_users: 3n,
        returning_users: 5n,
        resurrected_users: 2n,
      },
    ]);
    await expect(getUserLifecycleMix(now)).resolves.toEqual({
      available: true,
      periodDays: 30,
      activeUsers: 10,
      newUsers: 3,
      returningUsers: 5,
      resurrectedUsers: 2,
      window: { start: '2026-09-25T12:00:00.000Z', end: now.toISOString() },
    });
    const sql = queryRaw.mock.calls[0][0].join(' ');
    expect(sql).toContain('SELECT DISTINCT s."userId"');
    expect(sql).toContain('older."startTime"');
    expect(sql).toContain('previous."startTime"');
    expect(sql).toContain('u."importSourceId" IS NULL');
  });

  it('treats a valid empty period as zero, not unavailable', async () => {
    queryRaw.mockResolvedValueOnce([
      {
        active_users: 0n,
        new_users: 0n,
        returning_users: 0n,
        resurrected_users: 0n,
      },
    ]);
    await expect(getUserLifecycleMix(now)).resolves.toMatchObject({
      available: true,
      activeUsers: 0,
    });
  });

  it('rejects overlapping buckets and query failures', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    queryRaw.mockResolvedValueOnce([
      {
        active_users: 2n,
        new_users: 2n,
        returning_users: 1n,
        resurrected_users: 0n,
      },
    ]);
    await expect(getUserLifecycleMix(now)).resolves.toMatchObject({
      available: false,
    });
    queryRaw.mockRejectedValueOnce(new Error('database down'));
    await expect(getUserLifecycleMix(now)).resolves.toMatchObject({
      available: false,
    });
    log.mockRestore();
  });
});
