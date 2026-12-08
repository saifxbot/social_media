jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    $queryRaw: jest.fn(),
    $executeRaw: jest.fn(),
  },
}));

const prisma = require('@/lib/prisma/prisma').default as typeof import('@/lib/prisma/prisma').default;
const { getTimeToActivationMetric } =
  require('@/lib/analytics/time-to-activation') as typeof import('@/lib/analytics/time-to-activation');
const { recordUserActivation } =
  require('@/lib/analytics/record-user-activation') as typeof import('@/lib/analytics/record-user-activation');

const queryRaw = prisma.$queryRaw as jest.Mock;
const executeRaw = prisma.$executeRaw as jest.Mock;
const now = new Date('2026-10-20T12:00:00.000Z');

describe('Time to Activation', () => {
  beforeEach(() => {
    queryRaw.mockReset();
    executeRaw.mockReset();
  });

  it('starts the signup cohort at the explicitly armed tracking timestamp', async () => {
    const rollout = new Date('2026-10-19T12:00:00.000Z');
    queryRaw
      .mockResolvedValueOnce([{ startedAt: rollout }])
      .mockResolvedValueOnce([{ eligible_users: BigInt(4), activated_users: BigInt(2), median_seconds: 150 }]);

    const result = await getTimeToActivationMetric(now);

    expect(result).toEqual({
      available: true,
      periodDays: 30,
      eligibleUsers: 4,
      activatedUsers: 2,
      medianSeconds: 150,
      trackingStartedAt: rollout.toISOString(),
      window: { start: rollout.toISOString(), end: now.toISOString() },
    });
    expect(queryRaw.mock.calls[1].slice(1)).toEqual([now, now, rollout, now]);
    const sql = queryRaw.mock.calls[1][0].join(' ');
    expect(sql).toContain('a."activatedAt" >= u."createdAt"');
    expect(sql).toContain('u."importSourceId" IS NULL');
  });

  it('uses a rolling 30-day cohort after tracking has been live longer than 30 days', async () => {
    queryRaw
      .mockResolvedValueOnce([{ startedAt: new Date('2026-08-01T00:00:00.000Z') }])
      .mockResolvedValueOnce([{ eligible_users: BigInt(1), activated_users: BigInt(1), median_seconds: '3600.24' }]);

    const result = await getTimeToActivationMetric(now);
    expect(result.window.start).toBe('2026-09-20T12:00:00.000Z');
    expect(result.medianSeconds).toBe(3600.2);
  });

  it('does not turn no activated users into a false zero-minute median', async () => {
    queryRaw
      .mockResolvedValueOnce([{ startedAt: new Date('2026-10-19T00:00:00.000Z') }])
      .mockResolvedValueOnce([{ eligible_users: BigInt(3), activated_users: BigInt(0), median_seconds: null }]);

    await expect(getTimeToActivationMetric(now)).resolves.toMatchObject({
      available: true,
      eligibleUsers: 3,
      activatedUsers: 0,
      medianSeconds: null,
    });
  });

  it('marks missing migration or an invalid database result unavailable', async () => {
    queryRaw.mockResolvedValueOnce([]);
    await expect(getTimeToActivationMetric(now)).resolves.toMatchObject({
      available: false,
      medianSeconds: null,
    });

    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    queryRaw
      .mockResolvedValueOnce([{ startedAt: new Date('2026-10-19T00:00:00.000Z') }])
      .mockResolvedValueOnce([{ eligible_users: BigInt(1), activated_users: BigInt(2), median_seconds: 1 }]);
    await expect(getTimeToActivationMetric(now)).resolves.toMatchObject({
      available: false,
      medianSeconds: null,
    });
    errorSpy.mockRestore();
  });
});

describe('activation event persistence', () => {
  beforeEach(() => executeRaw.mockReset());

  it('writes an immutable earliest-action record with an atomic upsert', async () => {
    executeRaw.mockResolvedValueOnce(1);
    await recordUserActivation('user-1', 'comment_submitted', now);
    expect(executeRaw).toHaveBeenCalledTimes(1);
    expect(executeRaw.mock.calls[0][0].join(' ')).toContain('ON CONFLICT ("userId") DO UPDATE');
    expect(executeRaw.mock.calls[0].slice(1)).toEqual(['user-1', now, 'comment_submitted']);
  });

  it('does not fail the product action when analytics storage is unavailable', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    executeRaw.mockRejectedValueOnce(new Error('database unavailable'));
    await expect(recordUserActivation('user-1', 'like_added', now)).resolves.toBeUndefined();
    expect(errorSpy).toHaveBeenCalledTimes(1);
    errorSpy.mockRestore();
  });
});
