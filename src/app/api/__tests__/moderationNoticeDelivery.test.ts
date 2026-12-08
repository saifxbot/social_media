/**
 * Checklist item 6: the admin moderation routes send the affected user an in-app notice.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    post: { findUnique: jest.fn(), update: jest.fn(async () => ({})) },
    comment: { findUnique: jest.fn(), update: jest.fn(async () => ({})) },
    user: { findUnique: jest.fn(), update: jest.fn() },
    session: { deleteMany: jest.fn() },
    moderationAction: { create: jest.fn() },
    moderationCase: { updateMany: jest.fn() },
    report: { updateMany: jest.fn() },
    $transaction: jest.fn(async (ops: unknown[]) => Promise.all(ops as Promise<unknown>[])),
  },
}));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn() }));
jest.mock('@/lib/moderation/sanctionCache', () => ({ syncSanctionCache: jest.fn() }));
jest.mock('@/lib/admin/middleware-auth', () => ({
  getAuthenticatedAdmin: jest.fn(async () => ({ admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } })),
  requireAdminPermission: jest.fn(async () => ({
    auth: { admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } },
    errorResponse: null,
  })),
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'mod', role: 'ADMIN' }]) }));
jest.mock('@/lib/notifications/moderationNotification', () => ({
  notifyContentRemoved: jest.fn(),
  notifyAccountSuspended: jest.fn(),
  notifyAccountWarned: jest.fn(),
}));

import prisma from '@/lib/prisma/prisma';
import {
  notifyAccountSuspended,
  notifyAccountWarned,
  notifyContentRemoved,
} from '@/lib/notifications/moderationNotification';
import { PATCH as setContentStatus } from '@/app/api/admin/content/[type]/[id]/status/route';
import { PATCH as setUserStatus } from '@/app/api/admin/users/[id]/status/route';
import { POST as moderationAction } from '@/app/api/admin/moderation/action/route';

const db = prisma as any;
const req = (body: unknown) => new Request('http://t', { method: 'PATCH', body: JSON.stringify(body) }) as any;

beforeEach(() => jest.clearAllMocks());

describe('admin content status', () => {
  beforeEach(() => db.post.findUnique.mockResolvedValue({ id: 4, userId: 'owner', moderationStatus: 'ACTIVE' }));

  it('notifies the owner when a post is removed', async () => {
    const res = await setContentStatus(req({ action: 'REMOVE', reason: 'SPAM_COMMERCIAL' }), {
      params: { type: 'post', id: '4' },
    });
    expect(res.status).toBe(200);
    expect(notifyContentRemoved).toHaveBeenCalledWith({
      targetUserId: 'owner',
      kind: 'post',
      contentId: 4,
      reason: 'SPAM_COMMERCIAL',
    });
  });

  it('does not send the internal moderator note to the user', async () => {
    await setContentStatus(req({ action: 'HIDE', reason: 'OTHER', note: 'internal: repeat offender' }), {
      params: { type: 'post', id: '4' },
    });
    expect((notifyContentRemoved as jest.Mock).mock.calls[0][0].reason).toBe('OTHER');
  });

  it('sends nothing when content is restored', async () => {
    db.post.findUnique.mockResolvedValue({ id: 4, userId: 'owner', moderationStatus: 'HIDDEN' });
    await setContentStatus(req({ action: 'RESTORE', reason: 'APPEAL_GRANTED' }), { params: { type: 'post', id: '4' } });
    expect(notifyContentRemoved).not.toHaveBeenCalled();
  });
});

describe('admin user status', () => {
  beforeEach(() => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', moderationStatus: 'ACTIVE', suspendedUntil: null });
  });

  it('notifies a suspended user, with the end date', async () => {
    const until = new Date(Date.now() + 86_400_000);
    db.user.update.mockResolvedValue({ id: 'u1', moderationStatus: 'SUSPENDED', suspendedUntil: until });
    await setUserStatus(req({ action: 'SUSPEND', reason: 'HARASSMENT', suspendedUntil: until.toISOString() }), {
      params: { id: 'u1' },
    });
    expect(notifyAccountSuspended).toHaveBeenCalledWith({
      targetUserId: 'u1',
      suspendedUntil: until,
      reason: 'HARASSMENT',
    });
  });

  it('notifies a warned user', async () => {
    db.user.update.mockResolvedValue({ id: 'u1', moderationStatus: 'WARNED' });
    await setUserStatus(req({ newStatus: 'WARNED', reason: 'SPAM' }), { params: { id: 'u1' } });
    expect(notifyAccountWarned).toHaveBeenCalledWith({ targetUserId: 'u1', reason: 'SPAM' });
  });

  it('sends no notice for a ban (the user cannot sign in to read it)', async () => {
    db.user.update.mockResolvedValue({ id: 'u1', moderationStatus: 'BANNED' });
    await setUserStatus(req({ action: 'BAN', reason: 'SPAM' }), { params: { id: 'u1' } });
    expect(notifyAccountSuspended).not.toHaveBeenCalled();
    expect(notifyAccountWarned).not.toHaveBeenCalled();
  });
});

describe('admin moderation action', () => {
  it('notifies the comment author when a comment is hidden', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'mod', role: 'ADMIN' });
    db.comment.findUnique.mockResolvedValue({ userId: 'author' });
    await moderationAction(
      new Request('http://t', {
        method: 'POST',
        body: JSON.stringify({ actionType: 'HIDE_CONTENT', targetType: 'COMMENT', targetId: 12 }),
      }),
    );
    expect(notifyContentRemoved).toHaveBeenCalledWith({ targetUserId: 'author', kind: 'comment', contentId: 12 });
  });
});
