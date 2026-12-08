/**
 * Checklist item 7: admin actions write the fast sign-out cache — bans/suspensions sign the
 * user out, a session revoke signs out earlier logins, and lifting a sanction (incl. a
 * granted appeal) clears it so the user isn't locked out for good.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn(), update: jest.fn() },
    session: { deleteMany: jest.fn(async () => ({ count: 2 })) },
    appeal: { findUnique: jest.fn(), update: jest.fn(async () => ({})) },
    moderationAction: { findUnique: jest.fn() },
  },
}));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn() }));
jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/admin/middleware-auth', () => ({
  requireAdminPermission: jest.fn(async () => ({ auth: { admin: { id: 'admin' } }, errorResponse: null })),
  getAuthenticatedAdmin: jest.fn(async () => ({ admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } })),
}));
jest.mock('@/lib/notifications/moderationNotification', () => ({
  notifyAccountSuspended: jest.fn(),
  notifyAccountWarned: jest.fn(),
}));
jest.mock('@/lib/moderation/sanctionCache', () => ({ syncSanctionCache: jest.fn(), setSessionsRevokedAt: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { setSessionsRevokedAt, syncSanctionCache } from '@/lib/moderation/sanctionCache';
import { PATCH as setUserStatus } from '@/app/api/admin/users/[id]/status/route';
import { POST as revokeSessions } from '@/app/api/admin/users/[id]/sessions/revoke/route';
import { PATCH as decideAppeal } from '@/app/api/admin/appeals/[id]/route';

const db = prisma as any;
const req = (body: unknown) => new Request('http://t', { method: 'POST', body: JSON.stringify(body) }) as any;

beforeEach(() => jest.clearAllMocks());

it('a suspension signs the user out until it ends', async () => {
  const until = new Date(Date.now() + 86_400_000);
  db.user.findUnique.mockResolvedValue({ id: 'u', moderationStatus: 'ACTIVE' });
  db.user.update.mockResolvedValue({ id: 'u', moderationStatus: 'SUSPENDED', suspendedUntil: until });
  await setUserStatus(req({ action: 'SUSPEND', reason: 'SPAM', suspendedUntil: until.toISOString() }), {
    params: { id: 'u' },
  });
  expect(syncSanctionCache).toHaveBeenCalledWith('u', 'SUSPENDED', until);
});

it('restoring a user lifts the sign-out', async () => {
  db.user.findUnique.mockResolvedValue({ id: 'u', moderationStatus: 'BANNED' });
  db.user.update.mockResolvedValue({ id: 'u', moderationStatus: 'ACTIVE', suspendedUntil: null });
  await setUserStatus(req({ action: 'RESTORE', reason: 'APPEAL' }), { params: { id: 'u' } });
  expect(syncSanctionCache).toHaveBeenCalledWith('u', 'ACTIVE', null);
});

it('revoking sessions signs out every earlier login', async () => {
  db.user.findUnique.mockResolvedValue({ id: 'u', username: 'u' });
  const res = await revokeSessions(req({}), { params: { id: 'u' } });
  expect(res.status).toBe(200);
  expect(setSessionsRevokedAt).toHaveBeenCalledWith('u');
});

it('a granted appeal lifts the sign-out', async () => {
  db.appeal.findUnique.mockResolvedValue({
    id: 3,
    userId: 'u',
    moderationActionId: null,
    user: { moderationStatus: 'BANNED' },
  });
  await decideAppeal(req({ decision: 'REVERSED', reviewReason: 'mistake' }), { params: { id: '3' } });
  expect(db.user.update).toHaveBeenCalled();
  expect(syncSanctionCache).toHaveBeenCalledWith('u', 'ACTIVE');
});
