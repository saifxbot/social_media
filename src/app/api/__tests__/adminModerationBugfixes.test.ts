/**
 * Admin moderation bug fixes:
 *  - bulk actions set the status the action names (Restore used to hide content);
 *  - a sanction on a content report case suspends the content's author (it ran
 *    user.update with the content id), and the notification log records the real user;
 *  - "Restrict user" works via restrictedUntil (writing a RESTRICTED status failed),
 *    and a restricted user can browse but not create content.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    post: { updateMany: jest.fn(async () => ({ count: 1 })), findUnique: jest.fn(), update: jest.fn() },
    video: { updateMany: jest.fn(async () => ({ count: 1 })) },
    comment: { updateMany: jest.fn(async () => ({ count: 1 })) },
    channel: { updateMany: jest.fn(async () => ({ count: 1 })) },
    user: { findUnique: jest.fn(), update: jest.fn() },
    session: { deleteMany: jest.fn() },
    moderationCase: { findUnique: jest.fn(), update: jest.fn(async () => ({ id: 1 })) },
    report: { updateMany: jest.fn() },
    adminNotificationLog: { create: jest.fn() },
    userViolation: { create: jest.fn() },
  },
}));
jest.mock('@/lib/admin/middleware-auth', () => ({
  requireAdminPermission: jest.fn(async () => ({
    auth: { admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } },
    errorResponse: null,
  })),
  getAuthenticatedAdmin: jest.fn(async () => ({ admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } })),
}));
jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn() }));
jest.mock('@/lib/moderation/sanctionCache', () => ({ syncSanctionCache: jest.fn() }));
jest.mock('@/lib/notifications/moderationNotification', () => ({
  notifyContentRemoved: jest.fn(),
  notifyAccountSuspended: jest.fn(),
  notifyAccountWarned: jest.fn(),
  notifyAccountRestricted: jest.fn(),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';
import { notifyAccountRestricted, notifyAccountSuspended } from '@/lib/notifications/moderationNotification';
import { POST as bulkAction } from '@/app/api/admin/content/bulk-action/route';
import { PATCH as decideCase } from '@/app/api/admin/reports/[id]/route';
import { PATCH as setUserStatus } from '@/app/api/admin/users/[id]/status/route';
import { PATCH as patchUser } from '@/app/api/admin/users/[id]/route';
import { getActiveSanction } from '@/lib/moderation/enforcement.service';

const db = prisma as any;
const req = (body: unknown) =>
  new NextRequest('http://localhost/api/admin/x', { method: 'PATCH', body: JSON.stringify(body) });
const DAY = 86_400_000;

beforeEach(() => jest.clearAllMocks());

describe('bulk content actions', () => {
  const run = (action: string) =>
    bulkAction(req({ action, contentType: 'post', targetIds: [1, 2], reason: 'SPAM_COMMERCIAL', confirm: true }));

  it.each([
    ['HIDE', 'HIDDEN'],
    ['RESTRICT', 'RESTRICTED'],
    ['REMOVE', 'REMOVED_BY_ADMIN'],
    ['RESTORE', 'ACTIVE'],
  ])('%s sets %s', async (action, status) => {
    expect((await run(action)).status).toBe(200);
    expect(db.post.updateMany.mock.calls[0][0].data.moderationStatus).toBe(status);
  });

  it('a restore clears the removal type', async () => {
    await run('RESTORE');
    expect(db.post.updateMany.mock.calls[0][0].data.removalType).toBeNull();
  });

  it('an unknown action is rejected instead of hiding content', async () => {
    expect((await run('BANANA')).status).toBe(400);
    expect(db.post.updateMany).not.toHaveBeenCalled();
  });
});

describe('report case decisions', () => {
  const decide = (body: unknown) => decideCase(req(body), { params: { id: '1' } });

  it('a suspension on a content case suspends the content author, not the content id', async () => {
    db.moderationCase.findUnique.mockResolvedValue({ id: 1, targetType: 'POST', targetId: '55', reports: [] });
    db.post.findUnique.mockResolvedValue({ userId: 'author' });
    const res = await decide({ outcome: 'TEMPORARY_SUSPENSION', policyReason: 'HARASSMENT', suspensionDays: 3 });
    expect(res.status).toBe(200);
    expect(db.user.update.mock.calls[0][0].where).toEqual({ id: 'author' });
    expect(syncSanctionCache).toHaveBeenCalledWith('author', 'SUSPENDED', expect.any(Date));
    expect((notifyAccountSuspended as jest.Mock).mock.calls[0][0].targetUserId).toBe('author');
    expect(db.adminNotificationLog.create.mock.calls[0][0].data).toMatchObject({
      userId: 'author',
      status: 'DELIVERED',
    });
  });

  it('a sanction with no user to act on changes nothing', async () => {
    db.moderationCase.findUnique.mockResolvedValue({ id: 1, targetType: 'POST', targetId: '55', reports: [] });
    db.post.findUnique.mockResolvedValue(null);
    expect((await decide({ outcome: 'PERMANENT_BAN', policyReason: 'SPAM' })).status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
    expect(db.moderationCase.update).not.toHaveBeenCalled();
  });

  it('logs no "delivered" notification when none was sent', async () => {
    db.moderationCase.findUnique.mockResolvedValue({ id: 1, targetType: 'USER', targetId: 'u1', reports: [] });
    await decide({ outcome: 'PERMANENT_BAN', policyReason: 'SPAM' });
    expect(db.user.update.mock.calls[0][0].where).toEqual({ id: 'u1' });
    expect(db.adminNotificationLog.create).not.toHaveBeenCalled();
  });
});

describe('restrict user', () => {
  it('status route: stores the restriction in restrictedUntil and never writes a RESTRICTED status', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', moderationStatus: 'ACTIVE', restrictedUntil: null });
    db.user.update.mockImplementation(async ({ data }: any) => ({ id: 'u1', ...data }));
    const res = await setUserStatus(req({ action: 'RESTRICT', reason: 'SPAM' }), { params: { id: 'u1' } });
    expect(res.status).toBe(200);
    const { data } = db.user.update.mock.calls[0][0];
    expect(data.moderationStatus).toBe('ACTIVE');
    expect(data.restrictedUntil.getTime()).toBeGreaterThan(Date.now() + 6 * DAY);
    expect(notifyAccountRestricted).toHaveBeenCalled();
  });

  it('status route: restoring a restricted user lifts the restriction', async () => {
    db.user.findUnique.mockResolvedValue({
      id: 'u1',
      moderationStatus: 'ACTIVE',
      restrictedUntil: new Date(Date.now() + DAY),
    });
    db.user.update.mockImplementation(async ({ data }: any) => ({ id: 'u1', ...data }));
    const res = await setUserStatus(req({ action: 'RESTORE', reason: 'APPEAL' }), { params: { id: 'u1' } });
    expect(res.status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data).toMatchObject({ moderationStatus: 'ACTIVE', restrictedUntil: null });
  });

  it('users/[id] route: restrict works the same way', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', moderationStatus: 'WARNED' });
    db.user.update.mockImplementation(async ({ data }: any) => ({ id: 'u1', ...data }));
    const res = await patchUser(req({ action: 'RESTRICT', reason: 'SPAM' }), { params: { id: 'u1' } } as any);
    expect(res.status).toBe(200);
    expect(db.user.update.mock.calls[0][0].data.moderationStatus).toBe('WARNED');
    expect(db.user.update.mock.calls[0][0].data.restrictedUntil).toBeInstanceOf(Date);
  });

  it('a restricted user cannot create content, and an expired restriction no longer applies', async () => {
    db.user.findUnique.mockResolvedValue({
      moderationStatus: 'ACTIVE',
      suspendedUntil: null,
      restrictedUntil: new Date(Date.now() + DAY),
    });
    expect(await getActiveSanction('u1')).toMatchObject({ status: 'RESTRICTED', code: 'ACCOUNT_RESTRICTED' });
    db.user.findUnique.mockResolvedValue({
      moderationStatus: 'ACTIVE',
      suspendedUntil: null,
      restrictedUntil: new Date(Date.now() - DAY),
    });
    expect(await getActiveSanction('u1')).toBeNull();
  });
});
