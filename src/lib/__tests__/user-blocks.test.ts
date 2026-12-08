jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => {
  const transactionClient = {
    user: { count: jest.fn() },
    userBlock: { upsert: jest.fn() },
    follow: { deleteMany: jest.fn() },
    friendRequest: { deleteMany: jest.fn() },
    activity: { deleteMany: jest.fn() },
    subscription: { deleteMany: jest.fn() },
    businessPageFollow: { findMany: jest.fn(), deleteMany: jest.fn(), count: jest.fn() },
    businessPage: { update: jest.fn() },
  };
  const client = {
    userBlock: { count: jest.fn(), findMany: jest.fn(), deleteMany: jest.fn() },
    user: { count: jest.fn() },
    $transaction: jest.fn((callback: (tx: typeof transactionClient) => unknown) => callback(transactionClient)),
    transactionClient,
  };
  return { __esModule: true, default: client };
});

import prisma from '@/lib/prisma/prisma';

import {
  activeUserWhere,
  areUsersBlocked,
  blockUser,
  unblockUser,
  UserBlockServiceError,
  visibleUserWhere,
} from '@/lib/user-blocks';

const mockPrisma = prisma as any;
const transactionClient = mockPrisma.transactionClient;

describe('user blocking service', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    transactionClient.user.count.mockResolvedValue(1);
    transactionClient.businessPageFollow.findMany.mockResolvedValue([]);
  });

  it('builds a mutual visibility filter', () => {
    expect(visibleUserWhere('viewer')).toEqual({
      AND: [
        activeUserWhere,
        { blocksReceived: { none: { blockerId: 'viewer' } } },
        { blocksCreated: { none: { blockedId: 'viewer' } } },
      ],
    });
    // Logged-out callers still never see banned or deleted accounts.
    expect(visibleUserWhere(undefined)).toEqual({ AND: [activeUserWhere] });
  });

  it('recognizes a block in either direction', async () => {
    mockPrisma.user.count.mockResolvedValue(0);
    mockPrisma.userBlock.count.mockResolvedValueOnce(1).mockResolvedValueOnce(0);
    await expect(areUsersBlocked('a', 'b')).resolves.toBe(true);
    await expect(areUsersBlocked('a', 'c')).resolves.toBe(false);
  });

  it('treats a banned or deleted account as unreachable', async () => {
    mockPrisma.userBlock.count.mockResolvedValue(0);
    mockPrisma.user.count.mockResolvedValue(1);
    await expect(areUsersBlocked('a', 'banned')).resolves.toBe(true);
    expect(mockPrisma.user.count).toHaveBeenCalledWith({
      where: { id: { in: ['a', 'banned'] }, NOT: activeUserWhere },
    });
  });

  it('creates a block and removes reciprocal social ties in one transaction', async () => {
    await blockUser('blocker', 'target');

    expect(transactionClient.userBlock.upsert).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { blockerId_blockedId: { blockerId: 'blocker', blockedId: 'target' } },
      }),
    );
    expect(transactionClient.follow.deleteMany).toHaveBeenCalled();
    expect(transactionClient.activity.deleteMany).toHaveBeenCalled();
    expect(transactionClient.subscription.deleteMany).toHaveBeenCalled();
  });

  it('rejects self-blocking and missing users', async () => {
    await expect(blockUser('same', 'same')).rejects.toMatchObject<UserBlockServiceError>({ code: 'SELF_BLOCK' });
    transactionClient.user.count.mockResolvedValue(0);
    await expect(blockUser('a', 'missing')).rejects.toMatchObject<UserBlockServiceError>({
      code: 'USER_NOT_FOUND',
    });
  });

  it('unblocks idempotently without restoring relationships', async () => {
    await unblockUser('blocker', 'target');
    expect(mockPrisma.userBlock.deleteMany).toHaveBeenCalledWith({
      where: { blockerId: 'blocker', blockedId: 'target' },
    });
    expect(transactionClient.follow.deleteMany).not.toHaveBeenCalled();
  });
});
