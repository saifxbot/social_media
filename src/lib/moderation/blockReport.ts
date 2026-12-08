import prisma from '@/lib/prisma/prisma';
import { findOrCreateOpenCase } from '@/lib/moderation/reportCases';

/** Marks reports filed automatically when someone blocks a user, so moderators can tell them apart. */
export const BLOCK_REPORT_DESCRIPTION = 'Filed automatically when the reporter blocked this user.';

/**
 * Sends a block to the admin moderation queue as a USER report (Google Play UGC policy: blocking
 * abusive users must also notify the developer). Best-effort: a failure here must never undo or
 * fail the block itself. A user who already reported the target, or blocked them before, is not
 * reported again.
 */
export async function fileBlockReport(blockerId: string, blockedUserId: string): Promise<void> {
  try {
    const targetId = blockedUserId;
    const existing = await prisma.report.findFirst({
      where: { targetType: 'USER', targetId, reporterId: blockerId },
      select: { id: true },
    });
    if (existing) return;

    await prisma.report.create({
      data: {
        targetType: 'USER',
        targetId,
        reason: 'OTHER',
        description: BLOCK_REPORT_DESCRIPTION,
        reporterId: blockerId,
      },
    });
    await findOrCreateOpenCase('USER', targetId);
  } catch (error) {
    console.error('[blocks] Failed to file block report', error);
  }
}
