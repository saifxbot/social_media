import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { UserModerationStatus } from '@prisma/client';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';

export async function POST(req: NextRequest) {
  // A scheduler calls this with `Authorization: Bearer $CRON_SECRET`; otherwise it needs an
  // admin allowed to restore users. Previously anyone could trigger it.
  const cronSecret = process.env.CRON_SECRET;
  const isScheduler = Boolean(cronSecret) && req.headers.get('authorization') === `Bearer ${cronSecret}`;
  if (!isScheduler) {
    const { errorResponse } = await requireAdminPermission(req, 'users.restore');
    if (errorResponse) return errorResponse;
  }

  try {
    const now = new Date();

    // Find users with expired suspensions
    const expiredSuspendedUsers = await prisma.user.findMany({
      where: {
        moderationStatus: UserModerationStatus.SUSPENDED,
        suspendedUntil: { lte: now },
      },
      select: { id: true, username: true },
    });

    if (expiredSuspendedUsers.length === 0) {
      return NextResponse.json({ success: true, restoredCount: 0, message: 'No expired suspensions found.' });
    }

    const userIds = expiredSuspendedUsers.map((u) => u.id);

    const result = await prisma.user.updateMany({
      where: { id: { in: userIds } },
      data: {
        moderationStatus: UserModerationStatus.ACTIVE,
        suspendedUntil: null,
        moderationNote: 'Automatically restored after temporary suspension expired.',
      },
    });
    // The sign-out cache entry expires on its own at suspendedUntil; clear it anyway in case
    // the suspension was extended or shortened directly in the database.
    await Promise.all(userIds.map((userId) => syncSanctionCache(userId, UserModerationStatus.ACTIVE)));

    // Record audit entries for auto-restorations
    for (const user of expiredSuspendedUsers) {
      await prisma.auditLog.create({
        data: {
          adminId: 'SYSTEM_CRON',
          action: 'AUTO_RESTORE_EXPIRED_SUSPENSION',
          targetType: 'USER',
          targetId: user.id,
          reason: 'Temporary suspension reach expiry timestamp',
          outcome: 'SUCCESS',
        },
      });
    }

    return NextResponse.json({
      success: true,
      restoredCount: result.count,
      restoredUserIds: userIds,
      message: `Successfully auto-restored ${result.count} users whose temporary suspension expired.`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to expire suspensions cron', details: error.message }, { status: 500 });
  }
}
