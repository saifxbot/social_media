/**
 * Admin login: password must be verified before MFA; failures are audited (SEC-007).
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: {
      findFirst: jest.fn(),
      update: jest.fn(),
    },
  },
}));

jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/auth/passwordHash', () => ({
  verifyPassword: jest.fn(),
}));
jest.mock('@/lib/admin/mfa', () => ({
  generateMfaSecret: jest.fn(() => 'secret'),
  generateTotpUri: jest.fn(() => 'otpauth://test'),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { createAuditEntry } from '@/lib/admin/audit';
import { verifyPassword } from '@/lib/auth/passwordHash';
import { POST as adminLogin } from '@/app/api/admin/auth/login/route';

const db = prisma as any;
const verify = verifyPassword as jest.Mock;
const audit = createAuditEntry as jest.Mock;

const ADMIN = {
  id: 'admin-1',
  email: 'superadmin@platform.com',
  username: 'superadmin',
  name: 'Super Admin',
  adminRole: 'SUPER_ADMIN',
  password: 'salt:hash',
  isMfaEnabled: true,
  mfaSecret: 'totp-secret',
  disabledAt: null,
};

function request(body: unknown) {
  return new NextRequest('http://localhost/api/admin/auth/login', {
    method: 'POST',
    headers: {
      'content-type': 'application/json',
      'x-forwarded-for': '203.0.113.10',
      'user-agent': 'JestAgent/1.0',
    },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  db.user.findFirst.mockResolvedValue(ADMIN);
  verify.mockResolvedValue(true);
  audit.mockResolvedValue({});
});

describe('POST /api/admin/auth/login', () => {
  it('returns MFA challenge when password matches and does not audit failure', async () => {
    const res = await adminLogin(request({ identifier: 'superadmin', password: 'Admin@123456' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.requireMfa).toBe(true);
    expect(json.adminId).toBe('admin-1');
    expect(audit).not.toHaveBeenCalled();
  });

  it('returns generic 401 and audits when password is wrong (no MFA challenge)', async () => {
    verify.mockResolvedValue(false);

    const res = await adminLogin(request({ identifier: 'superadmin', password: 'wrong' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.requireMfa).toBeUndefined();
    expect(json.error).toBe('Invalid credentials or administrative role not assigned');
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        adminId: 'admin-1',
        action: 'ADMIN_LOGIN_FAILED',
        targetType: 'ADMIN',
        targetId: 'admin-1',
        outcome: 'FAILED',
        ipAddress: '203.0.113.10',
        userAgent: 'JestAgent/1.0',
      }),
    );
  });

  it('returns generic 401 without audit when identifier is unknown', async () => {
    db.user.findFirst.mockResolvedValue(null);

    const res = await adminLogin(request({ identifier: 'nobody', password: 'x' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.requireMfa).toBeUndefined();
    expect(audit).not.toHaveBeenCalled();
  });

  it('audits and rejects empty password for a known admin', async () => {
    const res = await adminLogin(request({ identifier: 'superadmin', password: '' }));
    const json = await res.json();

    expect(res.status).toBe(401);
    expect(json.requireMfa).toBeUndefined();
    expect(verify).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({
        action: 'ADMIN_LOGIN_FAILED',
        adminId: 'admin-1',
        outcome: 'FAILED',
      }),
    );
  });
});
