/**
 * MFA test bypass: development 123456, or TEST_MFA_SECRET when set (staging/QA).
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findUnique: jest.fn(), update: jest.fn() },
    adminSession: { create: jest.fn() },
  },
}));

jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/admin/mfa', () => ({
  verifyTotpToken: jest.fn(() => false),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { createAuditEntry } from '@/lib/admin/audit';
import { verifyTotpToken } from '@/lib/admin/mfa';
import { POST as verifyMfa } from '@/app/api/admin/auth/mfa/route';

const db = prisma as any;
const verifyTotp = verifyTotpToken as jest.Mock;
const audit = createAuditEntry as jest.Mock;

const ADMIN = {
  id: 'admin-1',
  email: 'superadmin@platform.com',
  username: 'superadmin',
  name: 'Super Admin',
  adminRole: 'SUPER_ADMIN',
  mfaSecret: 'JBSWY3DPEHPK3PXP',
  isMfaEnabled: true,
  disabledAt: null,
};

function request(body: unknown) {
  return new NextRequest('http://localhost/api/admin/auth/mfa', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const env = process.env as Record<string, string | undefined>;
const originalNodeEnv = process.env.NODE_ENV;
const originalTestMfaSecret = process.env.TEST_MFA_SECRET;

beforeEach(() => {
  jest.clearAllMocks();
  delete env.TEST_MFA_SECRET;
  db.user.findUnique.mockResolvedValue(ADMIN);
  db.adminSession.create.mockResolvedValue({
    id: 'session-1',
    adminId: ADMIN.id,
    token: 'tok',
    expiresAt: new Date(Date.now() + 86_400_000),
  });
  audit.mockResolvedValue({});
  verifyTotp.mockReturnValue(false);
});

afterAll(() => {
  env.NODE_ENV = originalNodeEnv;
  if (originalTestMfaSecret === undefined) delete env.TEST_MFA_SECRET;
  else env.TEST_MFA_SECRET = originalTestMfaSecret;
});

describe('POST /api/admin/auth/mfa — test bypass', () => {
  it('accepts 123456 in development even when TOTP verification fails', async () => {
    env.NODE_ENV = 'development';

    const res = await verifyMfa(request({ adminId: ADMIN.id, mfaCode: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
  });

  it('rejects 123456 in production when TEST_MFA_SECRET is unset', async () => {
    env.NODE_ENV = 'production';

    const res = await verifyMfa(request({ adminId: ADMIN.id, mfaCode: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.error).toBe('Invalid authentication code');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'ADMIN_MFA_FAILED', outcome: 'FAILED' }),
    );
    expect(db.adminSession.create).not.toHaveBeenCalled();
  });

  it('accepts TEST_MFA_SECRET in production when that env var is set', async () => {
    env.NODE_ENV = 'production';
    env.TEST_MFA_SECRET = '123456';

    const res = await verifyMfa(request({ adminId: ADMIN.id, mfaCode: '123456' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(db.adminSession.create).toHaveBeenCalled();
  });

  it('rejects a code that does not match TEST_MFA_SECRET', async () => {
    env.NODE_ENV = 'production';
    env.TEST_MFA_SECRET = '654321';

    const res = await verifyMfa(request({ adminId: ADMIN.id, mfaCode: '123456' }));
    expect(res.status).toBe(401);
    expect(db.adminSession.create).not.toHaveBeenCalled();
  });
});
