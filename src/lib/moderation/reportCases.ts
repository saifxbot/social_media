import prisma from '@/lib/prisma/prisma';
import { ModerationCaseStatus, ReportStatus, ReportTargetType } from '@prisma/client';

const OPEN_CASE_STATUSES = [ModerationCaseStatus.NEW, ModerationCaseStatus.UNDER_REVIEW];
const OPEN_REPORT_STATUSES = [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW];

/**
 * Returns the open ModerationCase for a target, creating one if none exists, and links
 * every still-open, unlinked report on that target to it. The admin report queue lists
 * cases, so a report only shows up there once it belongs to one; grouping by target
 * means a single admin decision resolves every duplicate report (RPT-006).
 */
export async function findOrCreateOpenCase(targetType: ReportTargetType, targetId: string) {
  let modCase = await prisma.moderationCase.findFirst({
    where: { targetType, targetId, status: { in: OPEN_CASE_STATUSES } },
    orderBy: { createdAt: 'asc' },
  });

  if (!modCase) {
    modCase = await prisma.moderationCase.create({
      data: { targetType, targetId, status: ModerationCaseStatus.NEW, priorityScore: 10 },
    });
  }

  await prisma.report.updateMany({
    where: { targetType, targetId, caseId: null, status: { in: OPEN_REPORT_STATUSES } },
    data: { caseId: modCase.id },
  });

  return modCase;
}

/** Whether the thing being reported exists (ids of every type but USER are integers). */
export async function reportTargetExists(targetType: ReportTargetType, targetId: string): Promise<boolean> {
  if (targetType === ReportTargetType.USER) {
    return (await prisma.user.count({ where: { id: targetId } })) > 0;
  }

  const id = Number(targetId);
  if (!Number.isSafeInteger(id) || id <= 0) return false;

  switch (targetType) {
    case ReportTargetType.POST:
      return (await prisma.post.count({ where: { id } })) > 0;
    case ReportTargetType.COMMENT:
      return (await prisma.comment.count({ where: { id } })) > 0;
    case ReportTargetType.VIDEO:
      return (await prisma.video.count({ where: { id } })) > 0;
    case ReportTargetType.VIDEO_COMMENT:
      return (await prisma.videoComment.count({ where: { id } })) > 0;
    case ReportTargetType.CHANNEL:
      return (await prisma.channel.count({ where: { id } })) > 0;
    case ReportTargetType.MARKETPLACE_LISTING:
      return (await prisma.marketplaceListing.count({ where: { id } })) > 0;
    default:
      return false;
  }
}

/** The user who owns a reportable item (for moderation notices), or null if unknown. */
export async function reportTargetOwnerId(targetType: ReportTargetType, targetId: string): Promise<string | null> {
  if (targetType === ReportTargetType.USER) return targetId;

  const id = Number(targetId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  switch (targetType) {
    case ReportTargetType.POST:
      return (await prisma.post.findUnique({ where: { id }, select: { userId: true } }))?.userId ?? null;
    case ReportTargetType.COMMENT:
      return (await prisma.comment.findUnique({ where: { id }, select: { userId: true } }))?.userId ?? null;
    case ReportTargetType.VIDEO:
      return (await prisma.video.findUnique({ where: { id }, select: { uploaderId: true } }))?.uploaderId ?? null;
    case ReportTargetType.VIDEO_COMMENT:
      return (await prisma.videoComment.findUnique({ where: { id }, select: { userId: true } }))?.userId ?? null;
    case ReportTargetType.CHANNEL:
      return (await prisma.channel.findUnique({ where: { id }, select: { ownerId: true } }))?.ownerId ?? null;
    case ReportTargetType.MARKETPLACE_LISTING:
      return (
        (await prisma.marketplaceListing.findUnique({ where: { id }, select: { sellerId: true } }))?.sellerId ?? null
      );
    default:
      return null;
  }
}

/** How a ReportTargetType is named in a user-facing moderation notice. */
export const REPORT_TARGET_KIND = {
  POST: 'post',
  COMMENT: 'comment',
  VIDEO: 'video',
  VIDEO_COMMENT: 'comment',
  CHANNEL: 'channel',
  MARKETPLACE_LISTING: 'listing',
} as const;

/**
 * Closes out every open report and open case on a target after an admin acts on it
 * outside the case flow (e.g. the direct warn/suspend/ban user routes), so the
 * target doesn't keep showing up in the moderation queue.
 */
export async function resolveOpenReportsForTarget(
  targetType: ReportTargetType,
  targetId: string,
  caseStatus: ModerationCaseStatus = ModerationCaseStatus.ACTION_TAKEN,
  moderatorId?: string,
  reportStatus: ReportStatus = ReportStatus.RESOLVED,
) {
  const now = new Date();
  await prisma.$transaction([
    prisma.report.updateMany({
      where: { targetType, targetId, status: { in: OPEN_REPORT_STATUSES } },
      data: { status: reportStatus, reviewedAt: now },
    }),
    prisma.moderationCase.updateMany({
      where: { targetType, targetId, status: { in: OPEN_CASE_STATUSES } },
      data: { status: caseStatus, ...(moderatorId && { assignedModeratorId: moderatorId }) },
    }),
  ]);
}
