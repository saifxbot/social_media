jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { getEventAcceptanceRate } from '../event-acceptance-rate';

const now = new Date('2026-10-21T12:00:00.000Z');
const firstReceivedAt = new Date('2026-10-20T10:00:00.000Z');

describe('Event Acceptance Rate', () => {
  it('counts each POST once, including validation failures, rate limits and server errors', async () => {
    const read = jest.fn().mockResolvedValue({
      firstReceivedAt,
      groups: [
        { statusCode: 200, _count: { _all: 90 } },
        { statusCode: 400, _count: { _all: 5 } },
        { statusCode: 429, _count: { _all: 3 } },
        { statusCode: 500, _count: { _all: 2 } },
      ],
    });
    const result = await getEventAcceptanceRate(now, read);

    expect(result).toMatchObject({
      available: true,
      totalRequests: 100,
      acceptedRequests: 90,
      rejectedRequests: 10,
      rateLimitedRequests: 3,
      serverErrorRequests: 2,
      acceptanceRate: 0.9,
      partialCoverage: true,
      coverageStart: firstReceivedAt.toISOString(),
      window: { start: '2026-10-14T11:59:00.000Z', end: '2026-10-21T11:59:00.000Z' },
    });
    expect(read).toHaveBeenCalledWith(new Date('2026-10-14T11:59:00.000Z'), new Date('2026-10-21T11:59:00.000Z'));
  });

  it('marks a valid empty rolling window available but leaves its rate undefined', async () => {
    const read = jest.fn().mockResolvedValue({
      firstReceivedAt: new Date('2026-09-01T00:00:00.000Z'),
      groups: [],
    });
    expect(await getEventAcceptanceRate(now, read)).toMatchObject({
      available: true,
      totalRequests: 0,
      acceptanceRate: null,
      partialCoverage: false,
    });
  });

  it('does not report a rate before any tracked request has settled', async () => {
    const read = jest.fn().mockResolvedValue({ firstReceivedAt: new Date('2026-10-21T11:59:30.000Z'), groups: [] });
    expect((await getEventAcceptanceRate(now, read)).available).toBe(false);
  });

  it('marks stale unsettled attempts unavailable rather than understating rejections', async () => {
    const read = jest.fn().mockResolvedValue({
      firstReceivedAt,
      groups: [
        { statusCode: 200, _count: { _all: 9 } },
        { statusCode: null, _count: { _all: 1 } },
      ],
    });
    expect(await getEventAcceptanceRate(now, read)).toMatchObject({
      available: false,
      totalRequests: 10,
      unsettledRequests: 1,
      acceptanceRate: null,
    });
  });

  it('rejects invalid counts and query errors', async () => {
    const errorLog = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const badCount = jest.fn().mockResolvedValue({
      firstReceivedAt,
      groups: [{ statusCode: 200, _count: { _all: -1 } }],
    });
    const unavailable = jest.fn().mockRejectedValue(new Error('database unavailable'));
    try {
      expect((await getEventAcceptanceRate(now, badCount)).available).toBe(false);
      expect((await getEventAcceptanceRate(now, unavailable)).available).toBe(false);
    } finally {
      errorLog.mockRestore();
    }
  });
});
