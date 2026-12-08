import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import {
  AdminActionTypes,
  ReportTargetType,
  ReportStatus,
  ModerationStatus,
  ModerationReason,
  VideoVisibility,
} from '@/types/definitions';
import { notifyContentRemoved } from '@/lib/notifications/moderationNotification';
import {
  REPORT_TARGET_KIND,
  findOrCreateOpenCase,
  reportTargetOwnerId,
  resolveOpenReportsForTarget,
} from '@/lib/moderation/reportCases';
import { ModerationCaseStatus } from '@prisma/client';

export async function POST(req: NextRequest) {
  const body = await req.json().catch(() => null);
  if (!body) {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { actionType, targetType, targetId, note } = body;
  if (!actionType || !targetType || targetId === undefined || targetId === null) {
    return NextResponse.json({ error: 'Missing required moderation action fields' }, { status: 400 });
  }

  // Dismiss = no violation: clear queue without touching content/account.
  if (actionType === AdminActionTypes.DISMISS_REPORT) {
    const { auth, errorResponse } = await requireAdminPermission(req, 'reports.resolve');
    if (errorResponse) return errorResponse;

    await resolveOpenReportsForTarget(
      targetType,
      String(targetId),
      ModerationCaseStatus.NO_VIOLATION,
      auth!.admin.id,
      ReportStatus.DISMISSED,
    );
    return NextResponse.json({ success: true });
  }

  // Escalate = mark case ESCALATED, keep reports open for senior review.
  if (actionType === AdminActionTypes.ESCALATE_REPORT) {
    const { auth, errorResponse } = await requireAdminPermission(req, 'reports.resolve');
    if (errorResponse) return errorResponse;

    const modCase = await findOrCreateOpenCase(targetType, String(targetId));
    const updated = await prisma.moderationCase.update({
      where: { id: modCase.id },
      data: {
        status: ModerationCaseStatus.ESCALATED,
        priorityScore: Math.max(modCase.priorityScore, 70),
        assignedModeratorId: auth!.admin.id,
      },
    });
    return NextResponse.json({ success: true, case: updated });
  }

  const { auth, errorResponse } = await requireAdminPermission(req, 'content.remove');
  if (errorResponse) return errorResponse;

  const moderatorId = auth!.admin.id;
  const numericId = Number(targetId);

  // Only Prisma ModerationActionType values can be persisted.
  if (actionType === AdminActionTypes.HIDE_CONTENT || actionType === AdminActionTypes.DELETE_CONTENT) {
    await prisma.moderationAction.create({
      data: {
        actionType,
        targetType,
        targetId: String(targetId),
        moderatorId,
        note,
      },
    });
  }

  const hideData = {
    moderationStatus: ModerationStatus.HIDDEN,
    moderatedAt: new Date(),
    moderatedBy: moderatorId,
    moderationReason: ModerationReason.POLICY_VIOLATION,
  };

  if (actionType === AdminActionTypes.HIDE_CONTENT) {
    if (targetType === ReportTargetType.COMMENT) {
      await prisma.comment.update({
        where: { id: numericId },
        data: { ...hideData, content: '[Hidden by moderation]' },
      });
    } else if (targetType === ReportTargetType.POST) {
      await prisma.post.update({ where: { id: numericId }, data: hideData });
    } else if (targetType === ReportTargetType.VIDEO) {
      await prisma.video.update({ where: { id: numericId }, data: hideData });
    } else if (targetType === ReportTargetType.VIDEO_COMMENT) {
      await prisma.videoComment.update({ where: { id: numericId }, data: hideData });
    } else if (targetType === ReportTargetType.CHANNEL) {
      await prisma.channel.update({
        where: { id: numericId },
        data: { moderationStatus: ModerationStatus.HIDDEN, moderatedBy: moderatorId },
      });
    } else if (targetType === ReportTargetType.MARKETPLACE_LISTING) {
      await prisma.marketplaceListing.update({
        where: { id: numericId },
        data: { status: 'DELETED', reservedForId: null },
      });
    }
  }

  if (actionType === AdminActionTypes.DELETE_CONTENT && targetType === ReportTargetType.COMMENT) {
    await prisma.comment.update({
      where: { id: numericId },
      data: {
        moderationStatus: ModerationStatus.REMOVED_BY_ADMIN,
        moderatedAt: new Date(),
        moderatedBy: moderatorId,
        moderationReason: ModerationReason.POLICY_VIOLATION,
      },
    });
  }

  if (actionType === AdminActionTypes.DELETE_CONTENT && targetType === ReportTargetType.POST) {
    await prisma.post.update({
      where: { id: numericId },
      data: {
        moderationStatus: ModerationStatus.REMOVED_BY_ADMIN,
        moderatedAt: new Date(),
        moderatedBy: moderatorId,
        moderationReason: ModerationReason.POLICY_VIOLATION,
      },
    });
  }

  if (actionType === AdminActionTypes.DELETE_CONTENT && targetType === ReportTargetType.VIDEO_COMMENT) {
    await prisma.videoComment.update({
      where: { id: numericId },
      data: {
        moderationStatus: ModerationStatus.REMOVED_BY_ADMIN,
        moderatedAt: new Date(),
        moderatedBy: moderatorId,
        moderationReason: ModerationReason.POLICY_VIOLATION,
      },
    });
  }

  if (actionType === AdminActionTypes.DELETE_CONTENT && targetType === ReportTargetType.VIDEO) {
    await prisma.video.update({
      where: { id: numericId },
      data: {
        moderationStatus: ModerationStatus.REMOVED_BY_ADMIN,
        visibility: VideoVisibility.PRIVATE,
        moderatedAt: new Date(),
        moderatedBy: moderatorId,
        moderationReason: ModerationReason.POLICY_VIOLATION,
      },
    });
  }

  if (actionType === AdminActionTypes.DELETE_CONTENT && targetType === ReportTargetType.CHANNEL) {
    await prisma.channel.update({
      where: { id: numericId },
      data: {
        moderationStatus: ModerationStatus.REMOVED_BY_ADMIN,
        terminatedAt: new Date(),
        moderatedBy: moderatorId,
        moderationReason: ModerationReason.POLICY_VIOLATION,
      },
    });
  }

  if (
    actionType === AdminActionTypes.DELETE_CONTENT &&
    targetType === ReportTargetType.MARKETPLACE_LISTING
  ) {
    await prisma.marketplaceListing.update({
      where: { id: numericId },
      data: { status: 'DELETED', reservedForId: null },
    });
  }

  await resolveOpenReportsForTarget(
    targetType,
    String(targetId),
    ModerationCaseStatus.ACTION_TAKEN,
    moderatorId,
  );

  const tookDown =
    actionType === AdminActionTypes.HIDE_CONTENT ||
    actionType === AdminActionTypes.DELETE_CONTENT;
  if (tookDown && targetType !== ReportTargetType.USER) {
    const ownerId = await reportTargetOwnerId(targetType, String(targetId)).catch(() => null);
    if (ownerId) {
      await notifyContentRemoved({
        targetUserId: ownerId,
        kind: REPORT_TARGET_KIND[targetType as keyof typeof REPORT_TARGET_KIND],
        contentId: numericId,
      });
    }
  }

  return NextResponse.json({ success: true });
}
