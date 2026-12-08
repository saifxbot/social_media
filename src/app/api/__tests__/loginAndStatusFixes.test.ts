/**
 * - A user suspended with no end date (open-ended, until an admin lifts it) is refused at
 *   every login path; before, mobile/email login and credential validation let them in.
 * - The admin status route rejects statuses the database can't store (PENDING_DELETION /
 *   DELETED) with a 400 instead of a 500.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: { user: { findUnique: jest.fn(), update: jest.fn() }, refreshToken: { create: jest.fn() } },
}));
jest.mock('@/lib/auth/passwordHash', () => ({ verifyPassword: jest.fn(async () => true) }));
jest.mock('@/lib/auth/otp', () => ({ checkOtpRateLimit: jest.fn(), createAndSendSignupOtp: jest.fn() }));
jest.mock('next-auth/jwt', () => ({ encode: jest.fn(async () => 'token') }));
jest.mock('@/lib/admin/middleware-auth', () => ({
  getAuthenticatedAdmin: jest.fn(async () => ({ admin: { id: 'admin', adminRole: 'SUPER_ADMIN' } })),
}));
jest.mock('@/lib/audit', () => ({ logAuditEvent: jest.fn() }));
jest.mock('@/lib/moderation/sanctionCache', () => ({ syncSanctionCache: jest.fn() }));
jest.mock('@/lib/notifications/moderationNotification', () => ({
  notifyAccountRestricted: jest.fn(),
  notifyAccountSuspended: jest.fn(),
  notifyAccountWarned: jest.fn(),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { POST as login } from '@/app/api/auth/login/route';
import { POST as validateCredentials } from '@/app/api/auth/validate-credentials/route';
import { PATCH as setUserStatus } from '@/app/api/admin/users/[id]/status/route';

const db = prisma as any;
const post = (body: unknown) => new NextRequest('http://t', { method: 'POST', body: JSON.stringify(body) });
const CREDS = { email: 'u@x.com', password: 'secret123' };
const user = (suspendedUntil: Date | null) => ({
  id: 'u1',
  email: 'u@x.com',
  name: 'U',
  password: 'hash',
  emailVerified: new Date(),
  moderationStatus: 'SUSPENDED',
  suspendedUntil,
});

beforeEach(() => jest.clearAllMocks());

describe('login with an open-ended suspension', () => {
  it('mobile/email login refuses it', async () => {
    db.user.findUnique.mockResolvedValue(user(null));
    expect((await login(post(CREDS))).status).toBe(403);
  });

  it('credential validation refuses it', async () => {
    db.user.findUnique.mockResolvedValue(user(null));
    const res = await validateCredentials(post(CREDS));
    expect(res.status).toBe(403);
    expect((await res.json()).error).toBe('This account is suspended.');
  });

  it('a suspension that has ended no longer blocks login', async () => {
    db.user.findUnique.mockResolvedValue(user(new Date(Date.now() - 1000)));
    expect((await login(post(CREDS))).status).toBe(200);
  });
});

describe('admin status route', () => {
  it.each(['PENDING_DELETION', 'DELETED', 'NONSENSE'])('rejects %s with a 400 and changes nothing', async (status) => {
    db.user.findUnique.mockResolvedValue({ id: 'u1', moderationStatus: 'ACTIVE', restrictedUntil: null });
    const res = await setUserStatus(post({ newStatus: status, reason: 'X' }) as any, { params: { id: 'u1' } });
    expect(res.status).toBe(400);
    expect(db.user.update).not.toHaveBeenCalled();
  });
});
