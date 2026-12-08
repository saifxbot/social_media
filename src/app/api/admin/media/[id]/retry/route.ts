import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { TranscodeStatus } from '@prisma/client';
import { markVideoTranscodesFailed } from '@/lib/media/persistTranscodeFailure';
import { cancelVideoTranscodeJobs, queueVideoTranscode } from '@/lib/redis/videoQueue';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const { auth, errorResponse } = await requireAdminPermission(req, 'media.retry');
  if (errorResponse) return errorResponse;

  try {
    const jobId = parseInt(params.id, 10);
    if (Number.isNaN(jobId)) {
      return NextResponse.json({ error: 'Invalid media job id' }, { status: 400 });
    }

    const body = await req.json().catch(() => ({}));
    const action = body.action || 'RETRY'; // RETRY or CANCEL

    const transcode = await prisma.videoTranscode.findUnique({
      where: { id: jobId },
      include: { video: true },
    });

    if (!transcode) {
      return NextResponse.json({ error: 'Media transcode job not found' }, { status: 404 });
    }

    let updatedJob;
    let cancelledQueueJobs = 0;
    if (action === 'CANCEL') {
      // Mark DB failed first so an in-flight worker abort-checks Video.status === FAILED.
      await prisma.video.update({
        where: { id: transcode.videoId },
        data: { status: 'FAILED' },
      });

      await markVideoTranscodesFailed(prisma, transcode.videoId, 'Cancelled by admin');

      cancelledQueueJobs = await cancelVideoTranscodeJobs(transcode.videoId);

      updatedJob = await prisma.videoTranscode.findUnique({ where: { id: jobId } });
      if (!updatedJob) {
        return NextResponse.json({ error: 'Media transcode job not found' }, { status: 404 });
      }
    } else {
      const originalFile = transcode.video.originalFile;
      if (!originalFile) {
        return NextResponse.json(
          { error: 'Cannot retry: parent video has no originalFile to enqueue' },
          { status: 400 },
        );
      }

      // Mark DB pending and parent processing, then enqueue real BullMQ work.
      await prisma.videoTranscode.updateMany({
        where: {
          videoId: transcode.videoId,
          status: { in: [TranscodeStatus.FAILED, TranscodeStatus.PENDING] },
        },
        data: { status: TranscodeStatus.PENDING, failureReason: null },
      });

      updatedJob = await prisma.videoTranscode.findUnique({ where: { id: jobId } });
      if (!updatedJob) {
        return NextResponse.json({ error: 'Media transcode job not found' }, { status: 404 });
      }

      await prisma.video.update({
        where: { id: transcode.videoId },
        data: { status: 'PROCESSING' },
      });

      await queueVideoTranscode(transcode.videoId, originalFile);
    }

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `${action}_MEDIA_JOB`,
      targetType: 'MEDIA_TRANSCODE_JOB',
      targetId: String(jobId),
      reason: `Operator performed ${action} on media job ${jobId}`,
      previousState: { status: transcode.status },
      newState: { status: updatedJob.status },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      job: updatedJob,
      cancelledQueueJobs: action === 'CANCEL' ? cancelledQueueJobs : undefined,
      message:
        action === 'RETRY'
          ? `Retry enqueued for video ${transcode.videoId} (transcode job ${jobId})`
          : `Cancelled media job ${jobId}; removed ${cancelledQueueJobs} queue job(s) for video ${transcode.videoId}`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to update media job', details: error.message }, { status: 500 });
  }
}
