import { NextRequest } from 'next/server';

jest.mock('@/lib/auth/getUserId', () => ({ getUserId: jest.fn().mockResolvedValue('viewer-1') }));
jest.mock('@/lib/analytics/server-event', () => ({ emitServerAnalyticsEvent: jest.fn() }));
jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    video: { findUnique: jest.fn() },
    subscription: { findUnique: jest.fn() },
  },
}));

const { POST } = require('../route') as typeof import('../route');
const prisma = require('@/lib/prisma/prisma').default;
const { getUserId } = require('@/lib/auth/getUserId');
const { emitServerAnalyticsEvent } = require('@/lib/analytics/server-event');

function request(body: unknown) {
  return new NextRequest('http://localhost/api/analytics/follower-conversion/eligible-view', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  });
}
const payload = { videoId: 42, playbackId: 'playback-123' };

describe('verified qualified non-follower view', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    getUserId.mockResolvedValue('viewer-1');
    prisma.video.findUnique.mockResolvedValue({
      id: 42,
      status: 'READY',
      visibility: 'PUBLIC',
      moderationStatus: 'ACTIVE',
      channel: { id: 7, ownerId: 'creator-1' },
    });
    prisma.subscription.findUnique.mockResolvedValue(null);
  });

  it('emits only after the server confirms an eligible non-subscriber', async () => {
    expect((await POST(request(payload))).status).toBe(200);
    expect(prisma.subscription.findUnique).toHaveBeenCalledWith({
      where: { channelId_userId: { channelId: 7, userId: 'viewer-1' } },
      select: { id: true },
    });
    expect(emitServerAnalyticsEvent).toHaveBeenCalledWith({
      event_name: 'QualifiedNonFollowerView',
      user_id: 'viewer-1',
      content_id: '42',
      creator_id: 'creator-1',
      properties: { playback_id: 'playback-123', metric_version: 1, metric_source: 'server_verified' },
    });
  });

  it('does not count existing subscribers, creators, or unready videos', async () => {
    prisma.subscription.findUnique.mockResolvedValue({ id: 1 });
    expect((await POST(request(payload))).status).toBe(200);
    expect(emitServerAnalyticsEvent).not.toHaveBeenCalled();
    prisma.video.findUnique.mockResolvedValue({
      id: 42,
      status: 'READY',
      visibility: 'PUBLIC',
      moderationStatus: 'ACTIVE',
      channel: { id: 7, ownerId: 'viewer-1' },
    });
    expect((await POST(request(payload))).status).toBe(200);
    prisma.video.findUnique.mockResolvedValue({
      id: 42,
      status: 'PROCESSING',
      visibility: 'PUBLIC',
      moderationStatus: 'ACTIVE',
      channel: { id: 7, ownerId: 'creator-1' },
    });
    expect((await POST(request(payload))).status).toBe(200);
    expect(emitServerAnalyticsEvent).not.toHaveBeenCalled();
  });

  it('rejects unsigned and malformed reports before querying the video', async () => {
    getUserId.mockResolvedValue(null);
    expect((await POST(request(payload))).status).toBe(401);
    expect(prisma.video.findUnique).not.toHaveBeenCalled();
    getUserId.mockResolvedValue('viewer-1');
    expect((await POST(request({ videoId: 42, playbackId: 'bad!' }))).status).toBe(400);
    expect(prisma.video.findUnique).not.toHaveBeenCalled();
  });
});
