import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { DeletionJobStatus } from '@prisma/client';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.delete_permanent');
  if (errorResponse) return errorResponse;

  try {
    const { id: userId } = await props.params;
    const body = await req.json();
    const { confirmTypedUsername, reason, legalHold = false } = body;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, email: true, moderationStatus: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    // Explicit typed confirmation check
    const expectedConfirm = user.username || user.email || user.id;
    if (!confirmTypedUsername || confirmTypedUsername.trim() !== expectedConfirm.trim()) {
      return NextResponse.json(
        { error: 'Typed confirmation mismatch. Must type exact username or email to confirm permanent deletion.' },
        { status: 400 }
      );
    }

    if (!reason) {
      return NextResponse.json({ error: 'Business & legal reason required for permanent deletion' }, { status: 400 });
    }

    // Check active appeals or legal hold
    const activeAppeals = await prisma.appeal.count({
      where: { userId, status: { in: ['SUBMITTED', 'UNDER_REVIEW'] } },
    });

    if (activeAppeals > 0 && !legalHold) {
      return NextResponse.json(
        { error: `User has ${activeAppeals} active pending appeal(s). Deletion blocked pending appeal resolution.` },
        { status: 400 }
      );
    }

    // Estimate affected records
    const [postsCount, videosCount, commentsCount] = await Promise.all([
      prisma.post.count({ where: { userId } }),
      prisma.video.count({ where: { uploaderId: userId } }),
      prisma.comment.count({ where: { userId } }),
    ]);

    const affectedCounts = JSON.stringify({
      posts: postsCount,
      videos: videosCount,
      comments: commentsCount,
    });

    // Create asynchronous deletion job
    const deletionJob = await prisma.userDeletionJob.create({
      data: {
        userId,
        status: DeletionJobStatus.PENDING,
        legalHold,
        affectedCounts,
        requestedBy: auth!.admin.id,
        confirmedBy: auth!.admin.id,
        // Due now: the purge-deleted-accounts cron picks it up on its next run (skipped while
        // legalHold is set). moderationStatus is untouched: PENDING_DELETION is not in the enum.
        scheduledFor: new Date(),
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: 'PERMANENT_DELETION_JOB_CREATED',
      targetType: 'USER_DELETION_JOB',
      targetId: deletionJob.id,
      reason,
      note: `Created permanent deletion job for user ${userId}. Affected: ${affectedCounts}`,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      job: deletionJob,
      message: `Asynchronous permanent deletion job ${deletionJob.id} queued successfully.`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to create deletion job', details: error.message }, { status: 500 });
  }
}
