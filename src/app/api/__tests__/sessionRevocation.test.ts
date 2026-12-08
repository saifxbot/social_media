/**
 * Checklist item 7 (immediate session revocation): a sanctioned user or revoked session
 * is signed out on the next page load (middleware) and treated as logged out by every
 * auth helper the API, mobile clients and the socket server use.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/redis/redisCache', () => ({ redisCache: { set: jest.fn(), del: jest.fn(), mget: jest.fn() } }));
jest.mock('@/auth', () => ({ auth: jest.fn() }));
jest.mock('next/headers', () => ({ headers: jest.fn(async () => new Headers()) }));
jest.mock('next-auth/jwt', () => ({ getToken: jest.fn(), decode: jest.fn() }));
jest.mock('@/lib/auth-edge', () => ({ verifyToken: jest.fn() }));

import { NextRequest } from 'next/server';
import { redisCache } from '@/lib/redis/redisCache';
import { auth } from '@/auth';
import { headers } from 'next/headers';
import { decode, getToken } from 'next-auth/jwt';
import { getServerUser } from '@/lib/getServerUser';
import { getUserId } from '@/lib/auth/getUserId';
import { resolvePagesApiUserId } from '@/lib/auth/resolvePagesApiUserId';
import { resolveSocketUserId } from '@/lib/auth/socketAuth';
import { middleware } from '@/middleware';

const redis = redisCache as any;
const BANNED = ['BANNED', null];
const CLEAN = [null, null];

beforeEach(() => {
  jest.clearAllMocks();
  process.env.AUTH_SECRET = 'test-secret';
  redis.mget.mockResolvedValue(CLEAN);
});

describe('auth helpers', () => {
  it('getServerUser: a sanctioned cookie session is signed out', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u', loginAt: 1 } });
    expect(await getServerUser()).toEqual([{ id: 'u', loginAt: 1 }]);
    redis.mget.mockResolvedValue(BANNED);
    expect(await getServerUser()).toEqual([undefined]);
  });

  it('getServerUser: a Bearer token issued before an admin revoke is signed out', async () => {
    (auth as jest.Mock).mockResolvedValue(null);
    (headers as jest.Mock).mockResolvedValue(new Headers({ authorization: 'Bearer abc' }));
    (decode as jest.Mock).mockResolvedValue({ sub: 'u', loginAt: 500 });
    redis.mget.mockResolvedValue([null, '1000']);
    expect(await getServerUser()).toEqual([undefined]);
    (decode as jest.Mock).mockResolvedValue({ sub: 'u', loginAt: 2000 });
    expect((await getServerUser())[0]).toMatchObject({ id: 'u' });
  });

  it('getUserId: sanctioned → null', async () => {
    (auth as jest.Mock).mockResolvedValue({ user: { id: 'u' } });
    redis.mget.mockResolvedValue(BANNED);
    expect(await getUserId(new NextRequest('http://t/api/x'))).toBeNull();
  });

  it('resolvePagesApiUserId and resolveSocketUserId: sanctioned → null', async () => {
    (decode as jest.Mock).mockResolvedValue({ sub: 'u' });
    redis.mget.mockResolvedValue(BANNED);
    expect(await resolvePagesApiUserId({ headers: {}, cookies: { 'authjs.session-token': 'tok' } } as any)).toBeNull();
    expect(await resolveSocketUserId({ cookieHeader: 'authjs.session-token=tok' })).toBeNull();

    redis.mget.mockResolvedValue(CLEAN);
    expect(await resolveSocketUserId({ cookieHeader: 'authjs.session-token=tok' })).toBe('u');
  });
});

describe('middleware', () => {
  const page = (path: string) =>
    new NextRequest(`http://localhost${path}`, { headers: { cookie: 'authjs.session-token=tok' } });

  beforeEach(() => (getToken as jest.Mock).mockResolvedValue({ id: 'u', loginAt: 1 }));

  it('lets a valid session through', async () => {
    const res = await middleware(page('/feed'));
    expect(res.headers.get('location')).toBeNull();
  });

  it('signs a banned user out to /login?revoked=1 and clears the session cookie', async () => {
    redis.mget.mockResolvedValue(BANNED);
    const res = await middleware(page('/feed'));
    expect(res.status).toBe(307);
    expect(res.headers.get('location')).toBe('http://localhost/login?from=%2Ffeed&revoked=1');
    expect(res.headers.get('set-cookie')).toMatch(/authjs\.session-token=;.*Expires=Thu, 01 Jan 1970/i);
  });

  it('on the login page itself, just clears the cookie (no redirect loop)', async () => {
    redis.mget.mockResolvedValue(BANNED);
    const res = await middleware(page('/login'));
    expect(res.headers.get('location')).toBeNull();
    expect(res.headers.get('set-cookie')).toMatch(/authjs\.session-token=;/);
  });
});
