/**
 * Reproduction tests for the reported issue:
 * "Remove the thumbnail while uploading a channel video -> app shows success,
 * but the video doesn't actually show up (channel video count doesn't increase)."
 *
 * These tests exercise the real API route handlers (mocking only prisma, storage,
 * rate-limit and the transcode queue) to check whether the SERVER is at fault.
 *
 * Findings encoded below:
 * - POST /api/channels/upload-video creates the Video row + VideoStats row and
 *   returns { success: true } whether or not a thumbnail is attached. No bug here.
 * - GET /api/channels/me computes videoCount from _count.videos with no status
 *   filter, so it reflects a newly created video immediately. No bug here either.
 *
 * The actual bug lives client-side (see the sibling test in
 * my-channel/__tests__/uploadSuccessRefreshesVideoCount.test.ts) — the upload
 * form's onSuccess handler never re-fetches /api/channels/me, so the displayed
 * count goes stale after every upload, thumbnail or not.
 */

jest.mock('@/lib/auth/getUserId', () => ({
  getUserId: jest.fn(async () => 'user_1'),
}));

jest.mock('@/lib/rate-limit/redisLimiter', () => ({
  checkRateLimit: jest.fn(async () => ({ allowed: true })),
}));

jest.mock('@/lib/redis/videoQueue', () => ({
  queueVideoTranscode: jest.fn(async () => {}),
}));

jest.mock('@/features/channels/services/VideoCleanupService', () => ({
  VideoCleanupService: { cleanupFailedUpload: jest.fn(async () => {}) },
}));

jest.mock('@/lib/storage/saveChannelVideoFile', () => ({
  saveChannelVideoFile: jest.fn(async ({ thumbnail }: { thumbnail?: Blob }) => ({
    videoFileName: `video-${Date.now()}.mp4`,
    thumbnailFileName: thumbnail ? `thumb-${Date.now()}.jpg` : null,
    duration: 12,
  })),
}));

jest.mock('@/lib/prisma/prisma', () => {
  const store = {
    channels: [{ id: 1, ownerId: 'user_1' }],
    videos: [] as Array<{ id: number; channelId: number }>,
  };

  return {
    __esModule: true,
    __store: store,
    default: {
      // Upload re-checks the uploader's moderation status (in-session sanctions).
      user: {
        findUnique: jest.fn(async () => ({ moderationStatus: 'ACTIVE', suspendedUntil: null })),
      },
      channel: {
        findUnique: jest.fn(async ({ where }: any) => store.channels.find((c) => c.id === where.id) || null),
        findFirst: jest.fn(async ({ where }: any) => {
          const channel = store.channels.find((c) => c.ownerId === where.ownerId);
          if (!channel) return null;
          return {
            ...channel,
            name: 'Test Channel',
            handle: 'test-channel',
            about: null,
            category: null,
            avatar: null,
            banner: null,
            createdAt: new Date(),
            moderationStatus: 'ACTIVE',
            moderationReason: null,
            moderatedAt: null,
            _count: {
              subscribers: 0,
              videos: store.videos.filter((v) => v.channelId === channel.id).length,
            },
          };
        }),
      },
      video: {
        create: jest.fn(async ({ data }: any) => {
          const video = { id: store.videos.length + 1, ...data };
          store.videos.push({ id: video.id, channelId: video.channelId });
          return video;
        }),
      },
      videoStats: {
        create: jest.fn(async () => ({})),
      },
    },
  };
});

import { NextRequest } from 'next/server';
import { POST as uploadVideo } from '../upload-video/route';
import { GET as getMyChannel } from '../me/route';

function buildUploadFormData({ withThumbnail }: { withThumbnail: boolean }) {
  const fd = new FormData();
  fd.append('title', 'My test video');
  fd.append('visibility', 'PUBLIC');
  fd.append('category', 'ENTERTAINMENT');
  fd.append('channelId', '1');
  fd.append('video', new Blob(['fake-video-bytes'], { type: 'video/mp4' }), 'video.mp4');
  if (withThumbnail) {
    fd.append('thumbnail', new Blob(['fake-image-bytes'], { type: 'image/jpeg' }), 'thumb.jpg');
  }
  return fd;
}

function uploadRequest(formData: FormData) {
  return new NextRequest('http://localhost/api/channels/upload-video', {
    method: 'POST',
    body: formData,
  });
}

function myChannelRequest() {
  return new NextRequest('http://localhost/api/channels/me', { method: 'GET' });
}

describe('POST /api/channels/upload-video with the thumbnail removed', () => {
  it('still creates the video and reports success (server does not fake success)', async () => {
    const res = await uploadVideo(uploadRequest(buildUploadFormData({ withThumbnail: false })));
    const body = await res.json();

    expect(res.status).toBe(200);
    expect(body.success).toBe(true);
    expect(body.video).toBeDefined();

    const { default: prisma } = require('@/lib/prisma/prisma');
    expect(prisma.video.create).toHaveBeenCalledTimes(1);
    expect(prisma.video.create.mock.calls[0][0].data.thumbnail).toBeNull();
    expect(prisma.videoStats.create).toHaveBeenCalledTimes(1);
  });

  it('increments the channel video count returned by GET /api/channels/me', async () => {
    const before = await (await getMyChannel(myChannelRequest())).json();

    await uploadVideo(uploadRequest(buildUploadFormData({ withThumbnail: false })));

    const after = await (await getMyChannel(myChannelRequest())).json();

    expect(after.channel.videoCount).toBe(before.channel.videoCount + 1);
  });

  it('behaves identically whether or not a thumbnail is attached', async () => {
    const withThumbRes = await uploadVideo(uploadRequest(buildUploadFormData({ withThumbnail: true })));
    const withoutThumbRes = await uploadVideo(uploadRequest(buildUploadFormData({ withThumbnail: false })));

    const withThumbBody = await withThumbRes.json();
    const withoutThumbBody = await withoutThumbRes.json();

    expect(withThumbBody.success).toBe(true);
    expect(withoutThumbBody.success).toBe(true);
  });
});
