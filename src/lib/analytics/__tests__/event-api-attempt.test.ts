jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    eventApiAttempt: {
      create: jest.fn(),
      update: jest.fn(),
    },
  },
}));

import prisma from '@/lib/prisma/prisma';
import { beginEventApiAttempt, completeEventApiAttempt } from '../event-api-attempt';

const attempts = prisma.eventApiAttempt as unknown as { create: jest.Mock; update: jest.Mock };

describe('event API attempt persistence', () => {
  beforeEach(() => {
    attempts.create.mockReset().mockResolvedValue({ id: 12n });
    attempts.update.mockReset().mockResolvedValue({});
  });

  it('records one payload-free row before processing the POST', async () => {
    expect(await beginEventApiAttempt()).toBe(12n);
    expect(attempts.create).toHaveBeenCalledWith({ data: {}, select: { id: true } });
  });

  it('settles the same row with the HTTP status', async () => {
    await completeEventApiAttempt(12n, 429);
    expect(attempts.update).toHaveBeenCalledWith({
      where: { id: 12n },
      data: { statusCode: 429, completedAt: expect.any(Date) },
    });
  });
});
