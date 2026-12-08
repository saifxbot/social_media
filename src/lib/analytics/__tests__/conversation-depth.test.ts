import prisma from '@/lib/prisma/prisma';
import {
  buildConversationDepthMetrics,
  getConversationDepthMetrics,
  getConversationDepthWindow,
} from '@/lib/analytics/conversation-depth';

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    $queryRaw: jest.fn(),
  },
}));

const queryRaw = prisma.$queryRaw as jest.Mock;

describe('conversation depth metrics', () => {
  const now = new Date('2026-10-17T12:00:00.000Z');

  beforeEach(() => {
    queryRaw.mockReset();
  });

  it('averages threaded replies and unique participants across post threads', () => {
    const result = buildConversationDepthMetrics(
      [
        { rootId: 1, replyCount: BigInt(2), participantCount: BigInt(2) },
        { rootId: 2, replyCount: BigInt(1), participantCount: BigInt(3) },
      ],
      now,
    );

    expect(result).toMatchObject({
      periodDays: 30,
      threadCount: 2,
      totalReplies: 3,
      averageRepliesPerThread: 1.5,
      averageParticipantsPerThread: 2.5,
    });
  });

  it('includes root-only threads without inflating the average', () => {
    const result = buildConversationDepthMetrics(
      [
        { rootId: 1, replyCount: BigInt(0), participantCount: BigInt(1) },
        { rootId: 2, replyCount: BigInt(1), participantCount: BigInt(2) },
        { rootId: 3, replyCount: BigInt(0), participantCount: BigInt(1) },
      ],
      now,
    );

    expect(result.averageRepliesPerThread).toBe(0.3333);
    expect(result.averageParticipantsPerThread).toBe(1.3333);
  });

  it('returns unavailable averages when no eligible post threads exist', () => {
    const result = buildConversationDepthMetrics([], now);

    expect(result.threadCount).toBe(0);
    expect(result.totalReplies).toBe(0);
    expect(result.averageRepliesPerThread).toBeNull();
    expect(result.averageParticipantsPerThread).toBeNull();
  });

  it('uses an exact rolling 30-day UTC window', () => {
    expect(getConversationDepthWindow(now)).toEqual({
      start: new Date('2026-09-17T12:00:00.000Z'),
      end: new Date('2026-10-17T12:00:00.000Z'),
    });
  });

  it('passes the rolling-window boundaries to the database query', async () => {
    queryRaw.mockResolvedValueOnce([{ rootId: 1, replyCount: BigInt(2), participantCount: BigInt(2) }]);

    const result = await getConversationDepthMetrics(now);

    expect(result.averageRepliesPerThread).toBe(2);
    expect(result.averageParticipantsPerThread).toBe(2);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0].slice(1)).toEqual([
      new Date('2026-09-17T12:00:00.000Z'),
      new Date('2026-10-17T12:00:00.000Z'),
      new Date('2026-10-17T12:00:00.000Z'),
    ]);
  });
});
