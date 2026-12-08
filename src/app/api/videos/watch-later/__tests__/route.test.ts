jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    video: { findUnique: jest.fn() },
    watchLater: { createMany: jest.fn() },
  },
}));
jest.mock('@/lib/getServerUser', () => ({ getServerUser: jest.fn() }));
jest.mock('@/lib/storage/fileNameToUrl', () => ({ fileNameToUrl: jest.fn() }));
jest.mock('@/lib/user-blocks', () => ({ visibleUserWhere: jest.fn() }));
jest.mock('@/lib/moderation/videoPolicy', () => ({
  isViewerAdult: jest.fn(),
  resolveVideoPolicy: jest.fn(),
  videoAgeWhere: jest.fn(),
  VIDEO_POLICY_SELECT: {},
}));
jest.mock('@/lib/videoQuality', () => ({ videoQualityLabel: jest.fn() }));
jest.mock('@/lib/analytics/record-video-save', () => ({ recordVideoSave: jest.fn() }));

import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { recordVideoSave } from '@/lib/analytics/record-video-save';
import { POST } from '@/app/api/videos/watch-later/route';

const userMock = getServerUser as jest.Mock;
const videoMock = prisma.video.findUnique as jest.Mock;
const createMock = prisma.watchLater.createMany as jest.Mock;
const recordMock = recordVideoSave as jest.Mock;
const request = () =>
  new Request('http://localhost/api/videos/watch-later', {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'user-agent': 'Mozilla/5.0' },
    body: JSON.stringify({ videoId: 42 }),
  });

describe('Watch Later save tracking', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    userMock.mockResolvedValue([{ id: 'user-1' }]);
    videoMock.mockResolvedValue({ id: 42 });
  });

  it('records one event only for a newly inserted save', async () => {
    createMock.mockResolvedValue({ count: 1 });
    const response = await POST(request());
    expect(response.status).toBe(200);
    expect(await response.json()).toEqual({ ok: true, added: true });
    expect(createMock).toHaveBeenCalledWith({ data: [{ userId: 'user-1', videoId: 42 }], skipDuplicates: true });
    expect(recordMock).toHaveBeenCalledWith('user-1', 42, 'Mozilla/5.0');
  });

  it('does not record duplicate saves', async () => {
    createMock.mockResolvedValue({ count: 0 });
    const response = await POST(request());
    expect(await response.json()).toEqual({ ok: true, added: false });
    expect(recordMock).not.toHaveBeenCalled();
  });

  it('does not record a failed database write', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      createMock.mockRejectedValue(new Error('database unavailable'));
      const response = await POST(request());
      expect(response.status).toBe(500);
      expect(recordMock).not.toHaveBeenCalled();
    } finally {
      log.mockRestore();
    }
  });
});
