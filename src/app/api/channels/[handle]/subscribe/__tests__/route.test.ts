import { NextRequest } from 'next/server';

jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn().mockResolvedValue('viewer-1') }));
jest.mock('@/lib/user-blocks', () => ({ areUsersBlocked: jest.fn().mockResolvedValue(false) }));
jest.mock('@/lib/analytics/record-user-activation', () => ({
  recordUserActivation: jest.fn().mockResolvedValue(undefined),
}));
jest.mock('@/lib/analytics/server-event', () => ({ emitServerAnalyticsEvent: jest.fn() }));
jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    channel: { findUnique: jest.fn() },
    subscription: { findUnique: jest.fn(), create: jest.fn(), deleteMany: jest.fn() },
  },
}));

const { POST, DELETE } = require('../route') as typeof import('../route');
const prisma = require('@/lib/prisma/prisma').default;
const { emitServerAnalyticsEvent } = require('@/lib/analytics/server-event');
const emit = emitServerAnalyticsEvent as jest.Mock;

const request = (method: 'POST' | 'DELETE') =>
  new NextRequest('http://localhost/api/channels/test-channel/subscribe', { method });
const params = { params: Promise.resolve({ handle: 'test-channel' }) };

describe('channel follow movement', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    prisma.channel.findUnique.mockResolvedValue({ id: 11, ownerId: 'creator-1' });
    prisma.subscription.findUnique.mockResolvedValue(null);
    prisma.subscription.create.mockResolvedValue({ createdAt: new Date('2026-10-23T10:00:00.000Z') });
    prisma.subscription.deleteMany.mockResolvedValue({ count: 1 });
  });

  it('emits one server-confirmed event after a successful subscribe', async () => {
    expect((await POST(request('POST'), params)).status).toBe(200);
    expect(emit).toHaveBeenCalledWith({
      event_name: 'SubscriptionAdded',
      user_id: 'viewer-1',
      content_id: '11',
      creator_id: 'creator-1',
      properties: { channel_handle: 'test-channel', metric_source: 'server_success' },
    });
  });

  it('does not emit for duplicate subscribe or no-op unsubscribe', async () => {
    prisma.subscription.findUnique.mockResolvedValue({ id: 1 });
    expect((await POST(request('POST'), params)).status).toBe(400);
    expect(emit).not.toHaveBeenCalled();

    prisma.subscription.deleteMany.mockResolvedValue({ count: 0 });
    expect((await DELETE(request('DELETE'), params)).status).toBe(200);
    expect(emit).not.toHaveBeenCalled();
  });

  it('emits one server-confirmed event when an existing subscription is removed', async () => {
    expect((await DELETE(request('DELETE'), params)).status).toBe(200);
    expect(emit).toHaveBeenCalledWith({
      event_name: 'SubscriptionRemoved',
      user_id: 'viewer-1',
      content_id: '11',
      creator_id: 'creator-1',
      properties: { channel_handle: 'test-channel', metric_source: 'server_success' },
    });
  });
});
