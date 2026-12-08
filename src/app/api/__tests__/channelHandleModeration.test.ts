/**
 * Moderated channels must not be publicly openable by handle (CNT-003 residual).
 * Owner (and staff with adminRole on the channel GET) may still access.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    channel: { findFirst: jest.fn(), findUnique: jest.fn() },
    user: { findUnique: jest.fn() },
    subscription: { findUnique: jest.fn() },
  },
}));

jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn() }));
jest.mock('@/lib/user-blocks', () => ({
  visibleUserWhere: jest.fn(() => ({})),
  areUsersBlocked: jest.fn(async () => false),
}));

import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getUserId } from '@/lib/auth/getUserId';
import { GET as getChannelByHandle } from '@/app/api/channels/[handle]/route';

const db = prisma as any;
const getUserIdMock = getUserId as jest.Mock;

const ACTIVE_CHANNEL = {
  id: 1,
  name: 'Gaming',
  handle: 'gaming',
  about: null,
  category: 'GAMING',
  avatar: null,
  banner: null,
  ownerId: 'owner-1',
  moderationStatus: 'ACTIVE',
  createdAt: new Date(),
  owner: { id: 'owner-1', name: 'Owner', username: 'owner', image: null },
  _count: { subscribers: 0, videos: 0 },
};

function request() {
  return new NextRequest('http://localhost/api/channels/gaming');
}

const params = { params: Promise.resolve({ handle: 'gaming' }) };

beforeEach(() => {
  jest.clearAllMocks();
  getUserIdMock.mockResolvedValue(null);
  db.channel.findFirst.mockResolvedValue(ACTIVE_CHANNEL);
  db.subscription.findUnique.mockResolvedValue(null);
});

describe('GET /api/channels/[handle] — moderation', () => {
  it('serves an ACTIVE channel to the public', async () => {
    const res = await getChannelByHandle(request(), params);
    expect(res.status).toBe(200);
    const json = await res.json();
    expect(json.channel.handle).toBe('gaming');
  });

  it('404s a moderated channel for anonymous viewers', async () => {
    db.channel.findFirst.mockResolvedValue({
      ...ACTIVE_CHANNEL,
      moderationStatus: 'REMOVED_BY_ADMIN',
    });

    const res = await getChannelByHandle(request(), params);
    expect(res.status).toBe(404);
  });

  it('404s a moderated channel for a non-owner viewer', async () => {
    getUserIdMock.mockResolvedValue('viewer-2');
    db.user.findUnique.mockResolvedValue({ adminRole: null });
    db.channel.findFirst.mockResolvedValue({
      ...ACTIVE_CHANNEL,
      moderationStatus: 'HIDDEN',
    });

    const res = await getChannelByHandle(request(), params);
    expect(res.status).toBe(404);
  });

  it('allows the owner to open their moderated channel', async () => {
    getUserIdMock.mockResolvedValue('owner-1');
    db.channel.findFirst.mockResolvedValue({
      ...ACTIVE_CHANNEL,
      moderationStatus: 'SUSPENDED',
    });

    const res = await getChannelByHandle(request(), params);
    expect(res.status).toBe(200);
  });

  it('allows staff (adminRole) to open a moderated channel', async () => {
    getUserIdMock.mockResolvedValue('staff-1');
    db.user.findUnique.mockResolvedValue({ adminRole: 'MODERATOR' });
    db.channel.findFirst.mockResolvedValue({
      ...ACTIVE_CHANNEL,
      moderationStatus: 'HIDDEN',
    });

    const res = await getChannelByHandle(request(), params);
    expect(res.status).toBe(200);
  });
});
