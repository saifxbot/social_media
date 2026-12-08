jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { $queryRaw: jest.fn() },
}));

const prisma = require('@/lib/prisma/prisma').default as typeof import('@/lib/prisma/prisma').default;
const { getOnboardingStepLatency } =
  require('@/lib/analytics/onboarding-step-latency') as typeof import('@/lib/analytics/onboarding-step-latency');

const queryRaw = prisma.$queryRaw as jest.Mock;
const now = new Date('2026-10-20T12:00:00.000Z');

describe('onboarding step latency', () => {
  beforeEach(() => queryRaw.mockReset());

  it('reports same-user start-to-completion latency over a rolling 30-day cohort', async () => {
    queryRaw.mockResolvedValue([
      {
        started_users: BigInt(21),
        completed_users: BigInt(6),
        median_hours: 2.345,
        p95_hours: 8.678,
      },
    ]);

    const result = await getOnboardingStepLatency(now);
    expect(result).toEqual({
      periodDays: 30,
      startedUsers: 21,
      completedUsers: 6,
      medianHours: 2.35,
      p95Hours: 8.68,
      window: {
        start: '2026-09-20T12:00:00.000Z',
        end: '2026-10-20T12:00:00.000Z',
      },
    });
    const sql = (queryRaw.mock.calls[0][0] as string[]).join('?');
    expect(sql).toContain('c."userId" = s."userId"');
    expect(sql).toContain('c."timestamp" >= s.started_at');
    expect(sql).toContain('c."eventType" = \'ONBOARDING_COMPLETED\'');
    expect(queryRaw.mock.calls[0].slice(1)).toEqual([new Date('2026-09-20T12:00:00.000Z'), now, now]);
  });

  it('distinguishes no completed pairs from zero-hour latency', async () => {
    queryRaw.mockResolvedValue([
      {
        started_users: BigInt(3),
        completed_users: BigInt(0),
        median_hours: null,
        p95_hours: null,
      },
    ]);
    const result = await getOnboardingStepLatency(now);
    expect(result.completedUsers).toBe(0);
    expect(result.medianHours).toBeNull();
    expect(result.p95Hours).toBeNull();
  });

  it('rejects inconsistent counts rather than displaying a misleading rate', async () => {
    queryRaw.mockResolvedValue([
      {
        started_users: BigInt(2),
        completed_users: BigInt(3),
        median_hours: 1,
        p95_hours: 2,
      },
    ]);
    await expect(getOnboardingStepLatency(now)).rejects.toThrow('Invalid onboarding latency counts');
  });
});

export {};
