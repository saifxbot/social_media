/**
 * Login must not leak MFA secrets: one-time enrollment only; prod never returns raw mfaSecret.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    user: { findFirst: jest.fn(), update: jest.fn() },
  },
}));

jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/auth/passwordHash', () => ({
  verifyPassword: jest.fn(async () => true),
}));
jest.mock('@/lib/admin/mfa', () => ({
  generateMfaSecret: jest.fn(() => 'NEWSECRETBASE32VALUE'),
  generateTotpUri: jest.fn(() => 'otpauth://totp/Amanah%20Admin:a@x?secret=NEWSECRETBASE32VALUE'),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { POST as adminLogin } from '@/app/api/admin/auth/login/route';

const db = prisma as any;
const originalNodeEnv = process.env.NODE_ENV;

const BASE_ADMIN = {
  id: 'admin-1',
  email: 'a@x',
  username: 'a',
  name: 'A',
  adminRole: 'SUPER_ADMIN',
  password: 'salt:hash',
  disabledAt: null,
};

function request(body: unknown) {
  return new NextRequest('http://localhost/api/admin/auth/login', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

beforeEach(() => {
  jest.clearAllMocks();
  db.user.update.mockResolvedValue({});
});

afterAll(() => {
  (process.env as Record<string, string | undefined>).NODE_ENV = originalNodeEnv;
});

describe('POST /api/admin/auth/login — MFA secret exposure', () => {
  it('does not return secret material when MFA is already enabled', async () => {
    db.user.findFirst.mockResolvedValue({
      ...BASE_ADMIN,
      isMfaEnabled: true,
      mfaSecret: 'EXISTINGSECRET',
    });

    const res = await adminLogin(request({ identifier: 'a', password: 'ok' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.requireMfa).toBe(true);
    expect(json.mfaSecretSetupRequired).toBe(false);
    expect(json.mfaSecret).toBeUndefined();
    expect(json.totpUri).toBeUndefined();
  });

  it('in production, first-time setup returns totpUri but not raw mfaSecret', async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    db.user.findFirst.mockResolvedValue({
      ...BASE_ADMIN,
      isMfaEnabled: false,
      mfaSecret: null,
    });

    const res = await adminLogin(request({ identifier: 'a', password: 'ok' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.mfaSecretSetupRequired).toBe(true);
    expect(json.totpUri).toContain('otpauth://');
    expect(json.mfaSecret).toBeUndefined();
    expect(db.user.update).toHaveBeenCalled();
  });

  it('does not re-emit secret material on later logins when secret already stored', async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'production';
    db.user.findFirst.mockResolvedValue({
      ...BASE_ADMIN,
      isMfaEnabled: false,
      mfaSecret: 'ALREADYSTORED',
    });

    const res = await adminLogin(request({ identifier: 'a', password: 'ok' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.mfaSecretSetupRequired).toBe(true);
    expect(json.mfaSecret).toBeUndefined();
    expect(json.totpUri).toBeUndefined();
    expect(db.user.update).not.toHaveBeenCalled();
  });

  it('in development, first-time setup may include raw mfaSecret', async () => {
    (process.env as Record<string, string | undefined>).NODE_ENV = 'development';
    db.user.findFirst.mockResolvedValue({
      ...BASE_ADMIN,
      isMfaEnabled: false,
      mfaSecret: null,
    });

    const res = await adminLogin(request({ identifier: 'a', password: 'ok' }));
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.mfaSecret).toBe('NEWSECRETBASE32VALUE');
    expect(json.totpUri).toBeDefined();
  });
});
