import { createHash } from 'crypto';
import { Prisma } from '@prisma/client';

const mockJwtVerify = jest.fn();
jest.mock('jose', () => ({
  createRemoteJWKSet: jest.fn(() => ({})),
  jwtVerify: (...args: unknown[]) => mockJwtVerify(...args),
  SignJWT: jest.fn(),
  importPKCS8: jest.fn(),
}));
jest.mock('next-auth/jwt', () => ({ encode: jest.fn(async () => 'session-token') }));
jest.mock('@/lib/event-producer', () => ({ sendEventImmediate: jest.fn(async () => undefined) }));

jest.mock('@/lib/prisma/prisma', () => {
  const tx = {
    user: { create: jest.fn(), update: jest.fn() },
    account: { create: jest.fn(), update: jest.fn() },
  };
  return {
    __esModule: true,
    default: {
      tx,
      account: { findUnique: jest.fn() },
      user: { findUnique: jest.fn() },
      $transaction: jest.fn(async (fn: (t: typeof tx) => unknown) => fn(tx)),
    },
  };
});

import prisma from '@/lib/prisma/prisma';
import { POST } from '../route';

// eslint-disable-next-line @typescript-eslint/no-explicit-any
const mockPrisma = prisma as any;
const tx = mockPrisma.tx;

const NONCE = 'raw-nonce';
const HASHED = createHash('sha256').update(NONCE).digest('hex');
const baseUser = { id: 'u1', email: 'a@b.com', name: null, image: null, moderationStatus: 'ACTIVE', suspendedUntil: null };

function call(body: unknown) {
  return POST({ json: async () => body } as never);
}

beforeEach(() => {
  jest.clearAllMocks();
  process.env.AUTH_SECRET = 'secret';
  process.env.APPLE_BUNDLE_ID = 'com.test.app';
  mockJwtVerify.mockResolvedValue({ payload: { sub: 'apple-sub', email: 'a@b.com', email_verified: 'true', nonce: HASHED } });
  mockPrisma.account.findUnique.mockResolvedValue(null);
  mockPrisma.user.findUnique.mockResolvedValue(null);
  tx.user.create.mockResolvedValue(baseUser);
  tx.account.create.mockResolvedValue({});
});

describe('POST /api/auth/apple/mobile', () => {
  it('400 without identityToken', async () => {
    expect((await call({})).status).toBe(400);
  });

  it('400 without nonce', async () => {
    expect((await call({ identityToken: 't' })).status).toBe(400);
  });

  it('500 when APPLE_BUNDLE_ID is not configured', async () => {
    delete process.env.APPLE_BUNDLE_ID;
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(500);
  });

  it('passes every configured audience to jwtVerify', async () => {
    process.env.APPLE_BUNDLE_ID = 'a.b, c.d';
    await call({ identityToken: 't', nonce: NONCE });
    expect(mockJwtVerify.mock.calls[0][2].audience).toEqual(['a.b', 'c.d']);
  });

  it('401 when verification fails', async () => {
    mockJwtVerify.mockRejectedValue(new Error('bad'));
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(401);
  });

  it('401 on nonce mismatch', async () => {
    expect((await call({ identityToken: 't', nonce: 'other' })).status).toBe(401);
  });

  it('accepts a token whose nonce claim is the raw nonce', async () => {
    mockJwtVerify.mockResolvedValue({ payload: { sub: 's', email: 'a@b.com', nonce: NONCE } });
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(200);
  });

  it('creates a new user with the body name and links the account in one transaction', async () => {
    const res = await call({ identityToken: 't', nonce: NONCE, fullName: { firstName: 'A', lastName: 'B' } });
    const json = await res.json();
    expect(res.status).toBe(200);
    expect(json.user.isNewUser).toBe(true);
    expect(mockPrisma.$transaction).toHaveBeenCalledTimes(1);
    expect(tx.user.create.mock.calls[0][0].data.name).toBe('A B');
    expect(tx.account.create).toHaveBeenCalled();
  });

  it('returns an existing user found by Apple sub without creating', async () => {
    mockPrisma.account.findUnique.mockResolvedValue({ id: 'acc', user: baseUser });
    const json = await (await call({ identityToken: 't', nonce: NONCE })).json();
    expect(json.user.isNewUser).toBe(false);
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.account.create).not.toHaveBeenCalled();
  });

  it('links to an existing user by verified email', async () => {
    mockPrisma.user.findUnique.mockResolvedValue(baseUser);
    const json = await (await call({ identityToken: 't', nonce: NONCE })).json();
    expect(json.user.isNewUser).toBe(false);
    expect(tx.user.create).not.toHaveBeenCalled();
    expect(tx.account.create).toHaveBeenCalled();
  });

  it('does not link by an unverified token email', async () => {
    mockJwtVerify.mockResolvedValue({ payload: { sub: 's', email: 'a@b.com', email_verified: false, nonce: HASHED } });
    await call({ identityToken: 't', nonce: NONCE });
    expect(mockPrisma.user.findUnique).not.toHaveBeenCalled();
  });

  it('403 for banned users and suspended users', async () => {
    mockPrisma.account.findUnique.mockResolvedValue({ id: 'a', user: { ...baseUser, moderationStatus: 'BANNED' } });
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(403);
    mockPrisma.account.findUnique.mockResolvedValue({
      id: 'a',
      user: { ...baseUser, moderationStatus: 'SUSPENDED', suspendedUntil: new Date(Date.now() + 1e6) },
    });
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(403);
  });

  it('409 on a unique conflict, with nothing committed', async () => {
    tx.account.create.mockRejectedValue(
      new Prisma.PrismaClientKnownRequestError('dup', { code: 'P2002', clientVersion: 'x' }),
    );
    expect((await call({ identityToken: 't', nonce: NONCE })).status).toBe(409);
  });
});
