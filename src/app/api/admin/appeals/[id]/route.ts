import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { AppealStatus, UserModerationStatus } from '@prisma/client';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'appeals.view');
  if (errorResponse) return errorResponse;

  try {
    const appealId = parseInt(params.id, 10);
    const appeal = await prisma.appeal.findUnique({
      where: { id: appealId },
      include: {
        user: { select: { id: true, username: true, name: true, email: true, moderationStatus: true } },
        reviewer: { select: { id: true, username: true, name: true } },
      },
    });

    if (!appeal) {
      return NextResponse.json({ error: 'Appeal record not found' }, { status: 404 });
    }

    return NextResponse.json({ appeal });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch appeal detail', details: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'appeals.resolve');
  if (errorResponse) return errorResponse;

  try {
    const appealId = parseInt(params.id, 10);
    const body = await req.json();
    const { decision, reviewReason, reviewNotes, allowSelfReview = false } = body; // UPHELD, MODIFIED, REVERSED

    if (!decision || !['UPHELD', 'MODIFIED', 'REVERSED'].includes(decision)) {
      return NextResponse.json({ error: 'Valid decision (UPHELD, MODIFIED, REVERSED) is required' }, { status: 400 });
    }

    const appeal = await prisma.appeal.findUnique({
      where: { id: appealId },
      include: { user: true },
    });

    if (!appeal) {
      return NextResponse.json({ error: 'Appeal not found' }, { status: 404 });
    }

    // APL-005 check: Original moderator should not review appeal unless exception recorded
    if (appeal.moderationActionId) {
      const originalAction = await prisma.moderationAction.findUnique({
        where: { id: appeal.moderationActionId },
      });
      if (originalAction && originalAction.moderatorId === auth!.admin.id && !allowSelfReview) {
        return NextResponse.json(
          { error: 'Original moderator cannot review the appeal against their own decision (APL-005).' },
          { status: 400 }
        );
      }
    }

    // Process decision
    let newStatus: AppealStatus = AppealStatus.UPHELD;
    if (decision === 'MODIFIED') newStatus = AppealStatus.MODIFIED;
    if (decision === 'REVERSED') newStatus = AppealStatus.REVERSED;

    // If REVERSED, restore user account / content state
    if (decision === 'REVERSED') {
      const isRestricted = Boolean(appeal.user.restrictedUntil && appeal.user.restrictedUntil > new Date());
      if (
        appeal.user.moderationStatus === UserModerationStatus.SUSPENDED ||
        appeal.user.moderationStatus === UserModerationStatus.BANNED ||
        isRestricted
      ) {
        await prisma.user.update({
          where: { id: appeal.userId },
          data: {
            moderationStatus: UserModerationStatus.ACTIVE,
            suspendedUntil: null,
            restrictedUntil: null,
          },
        });
        // Lift the immediate sign-out, or the restored user stays signed out (checklist item 7).
        await syncSanctionCache(appeal.userId, UserModerationStatus.ACTIVE);
      }
    }

    const updatedAppeal = await prisma.appeal.update({
      where: { id: appealId },
      data: {
        status: newStatus,
        reviewerId: auth!.admin.id,
        reviewReason: reviewReason || decision,
        reviewNotes: reviewNotes || null,
        reviewedAt: new Date(),
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    // APL-004: Reversal of decision does not delete original action or audit record
    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `APPEAL_DECISION_${decision}`,
      targetType: 'APPEAL',
      targetId: String(appealId),
      reason: reviewReason || `Appeal review completed with outcome ${decision}`,
      note: reviewNotes || null,
      previousState: { appealStatus: appeal.status },
      newState: { appealStatus: updatedAppeal.status },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      appeal: updatedAppeal,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to record appeal decision', details: error.message }, { status: 500 });
  }
}
