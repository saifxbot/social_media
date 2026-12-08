/**
 * Security: admin APIs authenticate from the real admin session (amanah_admin_session),
 * never from client-supplied x-admin-* headers, and every moderation route requires an
 * admin with the right permission. Uses the real middleware-auth / rbac code.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    adminSession: { findUnique: jest.fn(), update: jest.fn(async () => ({})) },
    user: {
      findFirst: jest.fn(),
      findUnique: jest.fn(),
      findMany: jest.fn(async () => []),
      groupBy: jest.fn(async () => []),
      update: jest.fn(),
      updateMany: jest.fn(async () => ({ count: 0 })),
    },
    report: {
      count: jest.fn(async () => 0),
      groupBy: jest.fn(async () => []),
      updateMany: jest.fn(async () => ({ count: 0 })),
    },
    moderationCase: { updateMany: jest.fn(async () => ({ count: 0 })) },
    moderationAction: { create: jest.fn() },
    userViolation: { create: jest.fn() },
    session: { deleteMany: jest.fn() },
    auditLog: { create: jest.fn() },
    $transaction: jest.fn(async (ops: unknown[]) => {
      if (Array.isArray(ops)) return Promise.all(ops);
      return ops;
    }),
  },
}));
// An ordinary signed-in (non-admin) user of the main app: must not get admin powers.
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn(async () => [{ id: 'regular-user' }]) }));
jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn() }));
jest.mock('@/lib/moderation/sanctionCache', () => ({ syncSanctionCache: jest.fn(), setSessionsRevokedAt: jest.fn() }));
jest.mock('@/lib/notifications/moderationNotification', () => ({
  notifyAccountSuspended: jest.fn(),
  notifyAccountWarned: jest.fn(),
  notifyContentRemoved: jest.fn(),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getAuthenticatedAdmin } from '@/lib/admin/middleware-auth';
import { PATCH as setUserStatus } from '@/app/api/admin/users/[id]/status/route';
import { PATCH as setContentStatus } from '@/app/api/admin/content/[type]/[id]/status/route';
import { POST as revokeSessions } from '@/app/api/admin/users/[id]/sessions/revoke/route';
import { POST as banUser } from '@/app/api/admin/moderation/users/[id]/BANNED/route';
import { POST as suspendUser } from '@/app/api/admin/moderation/users/[id]/SUSPENDED/route';
import { POST as warnUser } from '@/app/api/admin/moderation/users/[id]/WARNED/route';
import { POST as unbanUser } from '@/app/api/admin/moderation/users/[id]/unban/route';
import { GET as getModerationUser } from '@/app/api/admin/moderation/users/[id]/route';
import { GET as listModerationUsers } from '@/app/api/admin/moderation/users/route';
import { GET as moderationQueue } from '@/app/api/admin/moderation/route';
import { GET as moderationStats } from '@/app/api/admin/moderation/stats/route';
import { POST as expireSuspensions } from '@/app/api/admin/cron/expire-suspensions/route';

const db = prisma as any;
const env = process.env as Record<string, string | undefined>;
const ADMIN = {
  id: 'admin-1',
  username: 'a',
  email: 'a@x',
  name: 'A',
  adminRole: 'SUPER_ADMIN',
  isMfaEnabled: true,
  disabledAt: null,
};
const SPOOF = { 'x-admin-role': 'super_admin', 'x-admin-id': 'attacker' };

function request(opts: { body?: unknown; headers?: Record<string, string>; session?: boolean } = {}) {
  const headers = new Headers(opts.headers);
  if (opts.session) headers.set('cookie', 'amanah_admin_session=valid-token');
  return new NextRequest('http://localhost/api/admin/x', {
    method: 'POST',
    headers,
    ...(opts.body !== undefined && { body: JSON.stringify(opts.body) }),
  });
}
const idParams = (id = 'u1') => ({ params: Promise.resolve({ id }) });

beforeEach(() => {
  jest.clearAllMocks();
  delete env.ADMIN_DEV_AUTH_BYPASS;
  delete env.CRON_SECRET;
  db.user.findFirst.mockResolvedValue(ADMIN);
  db.adminSession.findUnique.mockImplementation(async ({ where }: any) =>
    where.token === 'valid-token'
      ? { id: 's1', token: 'valid-token', isRevoked: false, expiresAt: new Date(Date.now() + 3600_000), admin: ADMIN }
      : null,
  );
});

describe('getAuthenticatedAdmin', () => {
  it('rejects spoofed x-admin-* headers', async () => {
    expect(await getAuthenticatedAdmin(request({ headers: SPOOF }))).toBeNull();
  });

  it('accepts a real admin session', async () => {
    expect((await getAuthenticatedAdmin(request({ session: true })))?.admin.id).toBe('admin-1');
  });

  it('allows the header shortcut only in development with the explicit opt-in', async () => {
    const original = env.NODE_ENV;
    try {
      env.NODE_ENV = 'development';
      expect(await getAuthenticatedAdmin(request({ headers: SPOOF }))).toBeNull();
      env.ADMIN_DEV_AUTH_BYPASS = 'true';
      expect((await getAuthenticatedAdmin(request({ headers: SPOOF })))?.admin.id).toBe('admin-1');
      env.NODE_ENV = 'production';
      expect(await getAuthenticatedAdmin(request({ headers: SPOOF }))).toBeNull();
    } finally {
      env.NODE_ENV = original;
    }
  });
});

describe('routes that used to trust x-admin-* headers', () => {
  it('user status: spoofed headers get 401 and change nothing', async () => {
    const res = await setUserStatus(request({ headers: SPOOF, body: { action: 'BAN', reason: 'SPAM' } }), {
      params: { id: 'victim' },
    });
    expect(res.status).toBe(401);
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('content status: spoofed headers get 401', async () => {
    const res = await setContentStatus(request({ headers: SPOOF, body: { action: 'REMOVE', reason: 'SPAM' } }), {
      params: { type: 'post', id: '1' },
    });
    expect(res.status).toBe(401);
  });

  it('session revoke: spoofed headers get 401', async () => {
    expect((await revokeSessions(request({ headers: SPOOF, body: {} }), { params: { id: 'victim' } })).status).toBe(
      401,
    );
  });

  it('user status: a real admin session works', async () => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', moderationStatus: 'ACTIVE' });
    db.user.update.mockResolvedValue({ id: 'u1', moderationStatus: 'BANNED', suspendedUntil: null });
    const res = await setUserStatus(request({ session: true, body: { action: 'BAN', reason: 'SPAM' } }), {
      params: { id: 'u1' },
    });
    expect(res.status).toBe(200);
  });
});

describe('moderation/users routes', () => {
  const routes = [
    ['BANNED', banUser],
    ['SUSPENDED', suspendUser],
    ['WARNED', warnUser],
    ['unban', unbanUser],
  ] as const;

  it.each(routes)('%s: needs an admin session, not just any signed-in user', async (_name, handler) => {
    const res = await handler(request({ body: { reason: 'SPAM' } }), idParams());
    expect(res.status).toBe(401);
    expect(db.$transaction).not.toHaveBeenCalled();
  });

  it.each(routes)('%s: works for an admin (no longer crashes on params)', async (_name, handler) => {
    const res = await handler(request({ session: true, body: { reason: 'SPAM' } }), idParams('u1'));
    expect(res.status).toBe(200);
    expect(db.user.update).toHaveBeenCalledWith(expect.objectContaining({ where: { id: 'u1' } }));
  });

  it('user detail needs an admin and never returns credentials', async () => {
    expect((await getModerationUser(request(), idParams())).status).toBe(401);
    db.user.findUnique.mockResolvedValue({ id: 'u1' });
    const res = await getModerationUser(request({ session: true }), idParams('u1'));
    expect(res.status).toBe(200);
    expect(db.user.findUnique.mock.calls[0][0].omit).toEqual({
      password: true,
      mfaSecret: true,
      googleRefreshToken: true,
    });
  });

  it('user list, report queue and stats need an admin', async () => {
    expect((await listModerationUsers(request())).status).toBe(401);
    expect((await moderationQueue(request())).status).toBe(401);
    expect((await moderationStats(request())).status).toBe(401);
    expect(db.user.findMany).not.toHaveBeenCalled();
  });
});

describe('cron: expire suspensions', () => {
  it('rejects an anonymous caller', async () => {
    expect((await expireSuspensions(request())).status).toBe(401);
  });

  it('accepts the scheduler with CRON_SECRET', async () => {
    env.CRON_SECRET = 'cron-123';
    db.user.findMany.mockResolvedValue([]);
    const res = await expireSuspensions(request({ headers: { authorization: 'Bearer cron-123' } }));
    expect(res.status).toBe(200);
  });

  it('rejects a wrong CRON_SECRET', async () => {
    env.CRON_SECRET = 'cron-123';
    expect((await expireSuspensions(request({ headers: { authorization: 'Bearer nope' } }))).status).toBe(401);
  });
});
