import prisma from '@/lib/prisma/prisma';

const DAY_MS = 24 * 60 * 60 * 1000;
const SETTLEMENT_MS = 60 * 1000;

type StatusGroup = { statusCode: number | null; _count: { _all: number } };
type ReadAttempts = (start: Date, end: Date) => Promise<{ firstReceivedAt: Date | null; groups: StatusGroup[] }>;

const readAttempts: ReadAttempts = async (start, end) => {
  const [first, groups] = await Promise.all([
    prisma.eventApiAttempt.findFirst({ orderBy: { receivedAt: 'asc' }, select: { receivedAt: true } }),
    prisma.eventApiAttempt.groupBy({
      by: ['statusCode'],
      where: { receivedAt: { gte: start, lt: end } },
      _count: { _all: true },
    }),
  ]);
  return { firstReceivedAt: first?.receivedAt ?? null, groups };
};

export type EventAcceptanceRate = {
  available: boolean;
  periodDays: 7;
  totalRequests: number;
  acceptedRequests: number;
  rejectedRequests: number;
  rateLimitedRequests: number;
  serverErrorRequests: number;
  unsettledRequests: number;
  acceptanceRate: number | null;
  partialCoverage: boolean;
  coverageStart: string | null;
  window: { start: string; end: string };
};

function validCount(value: unknown): number {
  if (typeof value !== 'number' || !Number.isSafeInteger(value) || value < 0) {
    throw new Error('Invalid event API attempt count');
  }
  return value;
}

/** Ratio of successful POST /api/events requests to all received POSTs. */
export async function getEventAcceptanceRate(
  now: Date = new Date(),
  read: ReadAttempts = readAttempts,
): Promise<EventAcceptanceRate> {
  // Exclude the newest minute so in-flight requests do not temporarily invalidate the result.
  const end = new Date(now.getTime() - SETTLEMENT_MS);
  const start = new Date(end.getTime() - 7 * DAY_MS);
  const empty: EventAcceptanceRate = {
    available: false,
    periodDays: 7,
    totalRequests: 0,
    acceptedRequests: 0,
    rejectedRequests: 0,
    rateLimitedRequests: 0,
    serverErrorRequests: 0,
    unsettledRequests: 0,
    acceptanceRate: null,
    partialCoverage: false,
    coverageStart: null,
    window: { start: start.toISOString(), end: end.toISOString() },
  };

  try {
    const { firstReceivedAt, groups } = await read(start, end);
    if (!firstReceivedAt || !Number.isFinite(firstReceivedAt.getTime()) || firstReceivedAt >= end) return empty;

    let totalRequests = 0;
    let acceptedRequests = 0;
    let rateLimitedRequests = 0;
    let serverErrorRequests = 0;
    let unsettledRequests = 0;
    for (const group of groups) {
      const count = validCount(group._count._all);
      if (
        group.statusCode !== null &&
        (!Number.isInteger(group.statusCode) || group.statusCode < 100 || group.statusCode > 599)
      ) {
        throw new Error('Invalid event API status code');
      }
      totalRequests += count;
      if (!Number.isSafeInteger(totalRequests)) throw new Error('Invalid event API attempt count');
      if (group.statusCode === null) unsettledRequests += count;
      else if (group.statusCode >= 200 && group.statusCode < 300) acceptedRequests += count;
      else if (group.statusCode === 429) rateLimitedRequests += count;
      else if (group.statusCode >= 500) serverErrorRequests += count;
    }

    const rejectedRequests = totalRequests - acceptedRequests - unsettledRequests;
    const coverageStart = firstReceivedAt > start ? firstReceivedAt : start;
    return {
      ...empty,
      available: unsettledRequests === 0,
      totalRequests,
      acceptedRequests,
      rejectedRequests,
      rateLimitedRequests,
      serverErrorRequests,
      unsettledRequests,
      acceptanceRate:
        unsettledRequests === 0 && totalRequests > 0
          ? Math.round((acceptedRequests / totalRequests) * 10000) / 10000
          : null,
      partialCoverage: firstReceivedAt > start,
      coverageStart: coverageStart.toISOString(),
    };
  } catch (error) {
    console.error('[event-acceptance-rate] Query unavailable:', error);
    return empty;
  }
}
