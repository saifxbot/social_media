/** Self-service deletion keeps the account for 14 days and can be cancelled until then. */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn() },
    userDeletionJob: { findFirst: jest.fn(), create: jest.fn(), updateMany: jest.fn() },
    activity: { create: jest.fn(), deleteMany: jest.fn() },
  },
}));
jest.mock('@/lib/moderation/sanctionCache', () => ({ setSessionsRevokedAt: jest.fn() }));

import {
  scheduleAccountDeletion,
  cancelAccountDeletion,
  DELETION_GRACE_DAYS,
  AccountDeletionError,
} from '@/lib/account/deleteAccount';
import prisma from '@/lib/prisma/prisma';
import { setSessionsRevokedAt } from '@/lib/moderation/sanctionCache';

const prismaMock = prisma as any;

beforeEach(() => {
  jest.clearAllMocks();
  prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', adminRole: null, deletedAt: null });
  prismaMock.userDeletionJob.findFirst.mockResolvedValue(null);
});

describe('scheduleAccountDeletion', () => {
  it('schedules the purge 14 days out, notifies the user and signs them out', async () => {
    const before = Date.now();
    const { scheduledFor } = await scheduleAccountDeletion('u1');

    const days = (scheduledFor.getTime() - before) / 86_400_000;
    expect(DELETION_GRACE_DAYS).toBe(14);
    expect(days).toBeGreaterThan(13.99);
    expect(days).toBeLessThan(14.01);
    expect(prismaMock.userDeletionJob.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ userId: 'u1', status: 'PENDING', requestedBy: 'u1', scheduledFor }),
    });
    expect(prismaMock.activity.create).toHaveBeenCalledWith({
      data: expect.objectContaining({ type: 'WARNING', targetUserId: 'u1' }),
    });
    expect(setSessionsRevokedAt).toHaveBeenCalledWith('u1', expect.any(Date));
  });

  it('does not push the date back when asked twice', async () => {
    const existing = { scheduledFor: new Date('2030-01-15'), createdAt: new Date('2030-01-01') };
    prismaMock.userDeletionJob.findFirst.mockResolvedValue(existing);

    const result = await scheduleAccountDeletion('u1');

    expect(result.scheduledFor).toEqual(existing.scheduledFor);
    expect(prismaMock.userDeletionJob.create).not.toHaveBeenCalled();
  });

  it('refuses admin accounts', async () => {
    prismaMock.user.findUnique.mockResolvedValue({ id: 'u1', adminRole: 'SUPER', deletedAt: null });
    await expect(scheduleAccountDeletion('u1')).rejects.toMatchObject({ status: 403 });
  });
});

describe('cancelAccountDeletion', () => {
  it('cancels a self-requested deletion and removes the notice', async () => {
    prismaMock.userDeletionJob.updateMany.mockResolvedValue({ count: 1 });
    await cancelAccountDeletion('u1');

    expect(prismaMock.userDeletionJob.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({ where: expect.objectContaining({ userId: 'u1', requestedBy: 'u1' }) }),
    );
    expect(prismaMock.activity.deleteMany).toHaveBeenCalled();
  });

  it('404s when nothing is scheduled (e.g. an admin-forced deletion cannot be cancelled)', async () => {
    prismaMock.userDeletionJob.updateMany.mockResolvedValue({ count: 0 });
    await expect(cancelAccountDeletion('u1')).rejects.toBeInstanceOf(AccountDeletionError);
  });
});
