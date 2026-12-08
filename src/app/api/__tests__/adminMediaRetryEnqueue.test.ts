/**
 * Admin media retry must enqueue a BullMQ job via queueVideoTranscode, not only flip DB PENDING.
 * Cancel must fail DB rows + remove/fail queue jobs.
 */
jest.mock('server-only', () => ({}));

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    videoTranscode: {
      findUnique: jest.fn(),
      update: jest.fn(),
      updateMany: jest.fn(),
      createMany: jest.fn(),
    },
    video: { update: jest.fn() },
  },
}));

jest.mock('@/lib/admin/middleware-auth', () => ({
  requireAdminPermission: jest.fn(async () => ({
    auth: { admin: { id: 'admin-1', adminRole: 'SUPER_ADMIN' } },
    errorResponse: null,
  })),
}));

jest.mock('@/lib/admin/audit', () => ({ createAuditEntry: jest.fn() }));
jest.mock('@/lib/redis/videoQueue', () => ({
  queueVideoTranscode: jest.fn(async () => {}),
  cancelVideoTranscodeJobs: jest.fn(async () => 1),
}));

import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { cancelVideoTranscodeJobs, queueVideoTranscode } from '@/lib/redis/videoQueue';
import { POST as retryMedia } from '@/app/api/admin/media/[id]/retry/route';

const db = prisma as any;
const enqueue = queueVideoTranscode as jest.Mock;
const cancelQueue = cancelVideoTranscodeJobs as jest.Mock;
const audit = createAuditEntry as jest.Mock;
const requirePerm = requireAdminPermission as jest.Mock;

const TRANSCODE = {
  id: 17,
  videoId: 42,
  quality: 'P720',
  filePath: 'out.mp4',
  status: 'FAILED',
  failureReason: 'previous failure',
  video: {
    id: 42,
    status: 'FAILED',
    originalFile: 'uploads/original-42.mp4',
  },
};

function request(body: unknown = { action: 'RETRY' }) {
  return new NextRequest('http://localhost/api/admin/media/17/retry', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  });
}

const params = { params: Promise.resolve({ id: '17' }) };

beforeEach(() => {
  jest.clearAllMocks();
  requirePerm.mockResolvedValue({
    auth: { admin: { id: 'admin-1', adminRole: 'SUPER_ADMIN' } },
    errorResponse: null,
  });
  db.videoTranscode.findUnique.mockResolvedValue(TRANSCODE);
  db.videoTranscode.update.mockResolvedValue({ ...TRANSCODE, status: 'PENDING' });
  db.videoTranscode.updateMany.mockResolvedValue({ count: 1 });
  db.videoTranscode.createMany.mockResolvedValue({ count: 0 });
  db.video.update.mockResolvedValue({ id: 42, status: 'PROCESSING' });
  audit.mockResolvedValue({});
});

describe('POST /api/admin/media/[id]/retry', () => {
  it('requires media.retry permission', async () => {
    requirePerm.mockResolvedValue({
      auth: null,
      errorResponse: NextResponse.json({ error: 'Unauthorized' }, { status: 401 }),
    });

    const res = await retryMedia(request({ action: 'RETRY' }), params);
    expect(res.status).toBe(401);
    expect(enqueue).not.toHaveBeenCalled();
    expect(cancelQueue).not.toHaveBeenCalled();
  });

  it('rejects invalid media job id', async () => {
    const res = await retryMedia(request({ action: 'RETRY' }), {
      params: Promise.resolve({ id: 'nope' }),
    });
    expect(res.status).toBe(400);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('returns 404 when transcode job is missing', async () => {
    db.videoTranscode.findUnique.mockResolvedValue(null);
    const res = await retryMedia(request({ action: 'RETRY' }), params);
    expect(res.status).toBe(404);
    expect(enqueue).not.toHaveBeenCalled();
  });

  it('enqueues queueVideoTranscode on RETRY and clears failureReason', async () => {
    db.videoTranscode.findUnique
      .mockResolvedValueOnce(TRANSCODE)
      .mockResolvedValueOnce({ ...TRANSCODE, status: 'PENDING', failureReason: null });

    const res = await retryMedia(request({ action: 'RETRY' }), params);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(json.success).toBe(true);
    expect(requirePerm).toHaveBeenCalledWith(expect.anything(), 'media.retry');
    expect(db.videoTranscode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        data: { status: 'PENDING', failureReason: null },
      }),
    );
    expect(db.video.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 42 },
        data: { status: 'PROCESSING' },
      }),
    );
    expect(enqueue).toHaveBeenCalledWith(42, 'uploads/original-42.mp4');
    expect(cancelQueue).not.toHaveBeenCalled();
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'RETRY_MEDIA_JOB', targetId: '17' }),
    );
  });

  it('cancels BullMQ jobs and marks DB failed on CANCEL', async () => {
    db.videoTranscode.findUnique
      .mockResolvedValueOnce({
        ...TRANSCODE,
        status: 'PENDING',
        video: { ...TRANSCODE.video, status: 'PROCESSING' },
      })
      .mockResolvedValueOnce({
        ...TRANSCODE,
        status: 'FAILED',
        failureReason: 'Cancelled by admin',
      });

    const res = await retryMedia(request({ action: 'CANCEL' }), params);
    const json = await res.json();

    expect(res.status).toBe(200);
    expect(enqueue).not.toHaveBeenCalled();
    expect(db.video.update).toHaveBeenCalledWith(
      expect.objectContaining({
        where: { id: 42 },
        data: { status: 'FAILED' },
      }),
    );
    expect(db.videoTranscode.updateMany).toHaveBeenCalledWith(
      expect.objectContaining({
        where: expect.objectContaining({ videoId: 42 }),
        data: expect.objectContaining({ status: 'FAILED', failureReason: 'Cancelled by admin' }),
      }),
    );
    expect(cancelQueue).toHaveBeenCalledWith(42);
    expect(json.cancelledQueueJobs).toBe(1);
    expect(audit).toHaveBeenCalledWith(
      expect.objectContaining({ action: 'CANCEL_MEDIA_JOB', targetId: '17' }),
    );
  });

  it('rejects retry when originalFile is missing', async () => {
    db.videoTranscode.findUnique.mockResolvedValue({
      ...TRANSCODE,
      video: { ...TRANSCODE.video, originalFile: '' },
    });

    const res = await retryMedia(request({ action: 'RETRY' }), params);
    expect(res.status).toBe(400);
    expect(enqueue).not.toHaveBeenCalled();
  });
});
