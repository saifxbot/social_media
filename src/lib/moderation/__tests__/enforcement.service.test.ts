jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { user: { findUnique: jest.fn() } },
}));

import prisma from '@/lib/prisma/prisma';
import { getActiveSanction, rejectIfSanctioned } from '@/lib/moderation/enforcement.service';

const findUnique = (prisma as any).user.findUnique as jest.Mock;
const DAY = 24 * 60 * 60 * 1000;

describe('getActiveSanction', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reads the status from the database, not the session', async () => {
    findUnique.mockResolvedValue({ moderationStatus: 'ACTIVE', suspendedUntil: null });
    await getActiveSanction('user-1');
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'user-1' },
      select: { moderationStatus: true, suspendedUntil: true, restrictedUntil: true },
    });
  });

  it('allows ACTIVE and WARNED users', async () => {
    findUnique.mockResolvedValueOnce({ moderationStatus: 'ACTIVE', suspendedUntil: null });
    expect(await getActiveSanction('u')).toBeNull();
    findUnique.mockResolvedValueOnce({ moderationStatus: 'WARNED', suspendedUntil: null });
    expect(await getActiveSanction('u')).toBeNull();
  });

  it('allows an unknown user id through (auth layer handles that)', async () => {
    findUnique.mockResolvedValue(null);
    expect(await getActiveSanction('missing')).toBeNull();
  });

  it('blocks BANNED users', async () => {
    findUnique.mockResolvedValue({ moderationStatus: 'BANNED', suspendedUntil: null });
    expect(await getActiveSanction('u')).toMatchObject({ status: 'BANNED', code: 'ACCOUNT_BANNED' });
  });

  it('blocks a suspension that has not ended yet', async () => {
    const until = new Date(Date.now() + DAY);
    findUnique.mockResolvedValue({ moderationStatus: 'SUSPENDED', suspendedUntil: until });
    expect(await getActiveSanction('u')).toMatchObject({
      status: 'SUSPENDED',
      code: 'ACCOUNT_SUSPENDED',
      suspendedUntil: until,
    });
  });

  it('blocks an open-ended suspension (no end date)', async () => {
    findUnique.mockResolvedValue({ moderationStatus: 'SUSPENDED', suspendedUntil: null });
    expect(await getActiveSanction('u')).toMatchObject({ status: 'SUSPENDED', suspendedUntil: null });
  });

  it('allows a suspension that has already expired', async () => {
    findUnique.mockResolvedValue({ moderationStatus: 'SUSPENDED', suspendedUntil: new Date(Date.now() - DAY) });
    expect(await getActiveSanction('u')).toBeNull();
  });
});

describe('rejectIfSanctioned', () => {
  beforeEach(() => jest.clearAllMocks());

  it('returns null for a user in good standing', async () => {
    findUnique.mockResolvedValue({ moderationStatus: 'ACTIVE', suspendedUntil: null });
    expect(await rejectIfSanctioned('u')).toBeNull();
  });

  it('returns a 403 with the reason for a sanctioned user', async () => {
    const until = new Date(Date.now() + DAY);
    findUnique.mockResolvedValue({ moderationStatus: 'SUSPENDED', suspendedUntil: until });
    const res = await rejectIfSanctioned('u');
    expect(res?.status).toBe(403);
    expect(await res?.json()).toEqual({
      error: `Your account is suspended until ${until.toISOString()}.`,
      code: 'ACCOUNT_SUSPENDED',
      suspendedUntil: until.toISOString(),
    });
  });
});
