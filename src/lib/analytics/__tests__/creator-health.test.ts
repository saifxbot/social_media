import prisma from '@/lib/prisma/prisma';
import {
  buildCreatorHealthMetrics,
  getCreatorHealthMetrics,
  getCreatorHealthWindows,
} from '@/lib/analytics/creator-health';

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    channel: {
      findMany: jest.fn(),
    },
    video: {
      findMany: jest.fn(),
    },
  },
}));

const findMany = prisma.video.findMany as jest.Mock;
const findChannels = prisma.channel.findMany as jest.Mock;

describe('creator health metrics', () => {
  const now = new Date('2026-10-17T12:00:00.000Z');

  beforeEach(() => {
    findMany.mockReset();
    findChannels.mockReset();
  });

  it('deduplicates creators and calculates active and retained rates', () => {
    const result = buildCreatorHealthMetrics(
      [{ channelId: 1 }, { channelId: 2 }, { channelId: 3 }, { channelId: 1 }],
      [{ channelId: 1 }, { channelId: 2 }, { channelId: 99 }],
      [{ channelId: 2 }, { channelId: 3 }, { channelId: 2 }],
      now,
    );

    expect(result).toMatchObject({
      eligibleCreators: 3,
      activeCreators: 2,
      activeCreatorRate: 0.6667,
      previousActiveCreators: 2,
      retainedCreators: 1,
      creatorRetentionRate: 0.5,
    });
  });

  it('returns unavailable rates when their denominator is empty', () => {
    const result = buildCreatorHealthMetrics([], [], [], now);

    expect(result.activeCreatorRate).toBeNull();
    expect(result.creatorRetentionRate).toBeNull();
  });

  it('creates adjacent rolling 30-day UTC windows', () => {
    expect(getCreatorHealthWindows(now)).toEqual({
      currentEnd: new Date('2026-10-17T12:00:00.000Z'),
      currentStart: new Date('2026-09-17T12:00:00.000Z'),
      previousStart: new Date('2026-08-18T12:00:00.000Z'),
    });
  });

  it('queries eligible, current, and previous creator populations with exact boundaries', async () => {
    findChannels.mockResolvedValueOnce([{ id: 1 }, { id: 2 }]);
    findMany.mockResolvedValueOnce([{ channelId: 1 }]);
    findMany.mockResolvedValueOnce([{ channelId: 1 }, { channelId: 2 }]);

    const result = await getCreatorHealthMetrics(now);

    expect(result.activeCreatorRate).toBe(0.5);
    expect(result.creatorRetentionRate).toBe(0.5);
    expect(findChannels).toHaveBeenCalledTimes(1);
    expect(findMany).toHaveBeenCalledTimes(2);
    expect(findMany.mock.calls[0][0].where.createdAt).toEqual({
      gte: new Date('2026-09-17T12:00:00.000Z'),
      lt: new Date('2026-10-17T12:00:00.000Z'),
    });
    expect(findMany.mock.calls[1][0].where.createdAt).toEqual({
      gte: new Date('2026-08-18T12:00:00.000Z'),
      lt: new Date('2026-09-17T12:00:00.000Z'),
    });
  });
});
