import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';
import { notifyAccountSuspended } from '@/lib/notifications/moderationNotification';
import { ReportReason, UserModerationStatus, ModerationActionType, ReportTargetType } from '@prisma/client';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  // Admin-panel session with the matching permission (not just any signed-in user).
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.suspend');
  if (errorResponse) return errorResponse;
  const moderator = auth!.admin;

  const { id } = await props.params;

  let body;
  try {
    body = await req.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
  }

  const { reason, note, suspendedUntil } = body;

  if (!reason || !Object.values(ReportReason).includes(reason)) {
    return NextResponse.json({ error: 'Reason is required' }, { status: 400 });
  }

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        moderationStatus: UserModerationStatus.SUSPENDED,
        suspendedUntil: suspendedUntil ? new Date(suspendedUntil) : null,
      },
    }),

    prisma.moderationAction.create({
      data: {
        actionType: ModerationActionType.SUSPEND_USER,
        targetType: ReportTargetType.USER,
        targetId: id, // ensure this matches schema
        moderatorId: moderator.id,
        note: note ?? null,
      },
    }),

    prisma.userViolation.create({
      data: {
        userId: id,
        reason: reason as ReportReason,
        actionTaken: ModerationActionType.SUSPEND_USER,
      },
    }),
  ]);

  // In-app notice to the user (checklist item 6; best-effort).
  await notifyAccountSuspended({
    targetUserId: id,
    suspendedUntil: suspendedUntil ? new Date(suspendedUntil) : null,
    reason,
  });

  // Sign the user out immediately (checklist item 7).
  await syncSanctionCache(id, 'SUSPENDED', suspendedUntil ? new Date(suspendedUntil) : null);

  return NextResponse.json({ success: true });
}
