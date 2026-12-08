import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { purgeAccount } from '@/lib/account/purgeAccount';

// Accounts handled per run, so one run stays within the request time; the rest wait for the next.
const BATCH_SIZE = 25;

export async function POST(req: NextRequest) {
  // A scheduler calls this with `Authorization: Bearer $CRON_SECRET`; otherwise it needs an admin.
  const cronSecret = process.env.CRON_SECRET;
  const isScheduler = Boolean(cronSecret) && req.headers.get('authorization') === `Bearer ${cronSecret}`;
  if (!isScheduler) {
    const { errorResponse } = await requireAdminPermission(req, 'users.delete_permanent');
    if (errorResponse) return errorResponse;
  }

  const due = await prisma.userDeletionJob.findMany({
    where: { status: 'PENDING', scheduledFor: { lte: new Date() }, legalHold: false },
    orderBy: { scheduledFor: 'asc' },
    take: BATCH_SIZE,
    select: { id: true, userId: true },
  });

  let purged = 0;
  const failed: string[] = [];
  for (const job of due) {
    try {
      const outcome = await purgeAccount(job.userId);
      purged++;
      await prisma.auditLog.create({
        data: {
          adminId: 'SYSTEM_CRON',
          action: 'PURGE_DELETED_ACCOUNT',
          targetType: 'USER',
          targetId: job.userId,
          reason: `Deletion grace period ended (${outcome})`,
          outcome: 'SUCCESS',
        },
      });
    } catch (error) {
      console.error(`[purge-deleted-accounts] ${job.userId} failed:`, error);
      failed.push(job.userId);
      await prisma.userDeletionJob.update({ where: { id: job.id }, data: { status: 'FAILED' } });
    }
  }

  return NextResponse.json({ success: true, purgedCount: purged, failedCount: failed.length, message: `Purged ${purged} account(s).` });
}
