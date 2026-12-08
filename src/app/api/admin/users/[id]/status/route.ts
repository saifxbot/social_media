import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { ModerationCaseStatus, ReportTargetType, UserModerationStatus } from '@prisma/client';
import { getAuthenticatedAdmin } from '@/lib/admin/middleware-auth';
import { hasPermission, type PermissionAction } from '@/lib/admin/rbac';
import { validateUserStateTransition, UserState } from '@/lib/stateMachine';
import { logAuditEvent } from '@/lib/audit';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';
import {
  notifyAccountRestricted,
  notifyAccountSuspended,
  notifyAccountWarned,
} from '@/lib/notifications/moderationNotification';
import { resolveOpenReportsForTarget } from '@/lib/moderation/reportCases';

const DEFAULT_RESTRICTION_DAYS = 7;

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    // Identity and role come from the authenticated admin session, never from request
    // headers: those are client-controlled (and used to default to super_admin).
    const authenticated = await getAuthenticatedAdmin(req);
    if (!authenticated) {
      return NextResponse.json({ error: 'Unauthorized', code: 'AUTH_REQUIRED' }, { status: 401 });
    }
    const adminId = authenticated.admin.id;
    const adminRole = authenticated.admin.adminRole;
    const { id } = params;

    const body = await req.json();
    const { action, newStatus, reason, note, suspendedUntil, restrictedUntil } = body;

    // Determine target status
    let targetStatus: UserState = newStatus;
    if (action === 'BAN') targetStatus = 'BANNED';
    else if (action === 'SUSPEND') targetStatus = 'SUSPENDED';
    else if (action === 'RESTRICT') targetStatus = 'RESTRICTED';
    else if (action === 'RESTORE' || action === 'UNBAN') targetStatus = 'ACTIVE';
    else if (action === 'REQUEST_DELETION') targetStatus = 'PENDING_DELETION';

    if (!targetStatus) {
      return NextResponse.json({ error: 'Missing target status or valid action' }, { status: 400 });
    }

    // Only statuses the database can store (RESTRICTED is kept in restrictedUntil). The
    // state machine also knows PENDING_DELETION / DELETED, but UserModerationStatus has
    // no such values, so writing one failed with a 500; account deletion isn't defined yet.
    const supportedStatuses: string[] = [...Object.values(UserModerationStatus), 'RESTRICTED'];
    if (!supportedStatuses.includes(targetStatus)) {
      return NextResponse.json({ error: `Account status '${targetStatus}' is not supported yet` }, { status: 400 });
    }

    // Standardized reason check (USR-004)
    if (!reason || typeof reason !== 'string' || !reason.trim()) {
      return NextResponse.json(
        { error: 'A standardized reason is required for account status changes' },
        { status: 400 },
      );
    }

    // Permission enforcement per action (RBAC-002, RBAC-003). Restrict ≡ suspend gate.
    let requiredPermission: PermissionAction = 'users.view';
    if (targetStatus === 'BANNED') requiredPermission = 'users.ban';
    else if (targetStatus === 'SUSPENDED' || targetStatus === 'RESTRICTED') requiredPermission = 'users.suspend';
    else if (targetStatus === 'ACTIVE') requiredPermission = 'users.restore';

    if (!hasPermission(adminRole, requiredPermission)) {
      return NextResponse.json(
        { error: `Forbidden: Admin role '${adminRole}' lacks permission '${requiredPermission}'` },
        { status: 403 },
      );
    }

    // Suspensions require an expiry date/time (USR-005)
    let parsedSuspendedUntil: Date | null = null;
    if (targetStatus === 'SUSPENDED') {
      if (!suspendedUntil) {
        return NextResponse.json(
          { error: 'Suspension requires a valid expiry date/time (suspendedUntil)' },
          { status: 400 },
        );
      }
      parsedSuspendedUntil = new Date(suspendedUntil);
      if (isNaN(parsedSuspendedUntil.getTime()) || parsedSuspendedUntil <= new Date()) {
        return NextResponse.json(
          { error: 'Suspension expiry date must be a valid future date/time' },
          { status: 400 },
        );
      }
    }

    // Restrictions live in restrictedUntil, not moderationStatus: the
    // UserModerationStatus enum has no RESTRICTED value, so writing it failed with a 500.
    // A restricted user keeps browsing but can't create content (see getActiveSanction).
    let parsedRestrictedUntil: Date | null = null;
    if (targetStatus === 'RESTRICTED') {
      parsedRestrictedUntil = restrictedUntil
        ? new Date(restrictedUntil)
        : new Date(Date.now() + DEFAULT_RESTRICTION_DAYS * 24 * 60 * 60 * 1000);
      if (isNaN(parsedRestrictedUntil.getTime()) || parsedRestrictedUntil <= new Date()) {
        return NextResponse.json(
          { error: 'Restriction end date must be a valid future date/time' },
          { status: 400 },
        );
      }
    }

    // Fetch existing user
    const existingUser = await prisma.user.findUnique({
      where: { id },
      select: {
        id: true,
        username: true,
        email: true,
        moderationStatus: true,
        suspendedUntil: true,
        restrictedUntil: true,
        moderationNote: true,
      },
    });

    if (!existingUser) {
      return NextResponse.json({ error: 'Target user not found' }, { status: 404 });
    }

    // An unexpired restriction counts as the RESTRICTED state, so Restore can lift it.
    const isRestricted =
      Boolean(existingUser.restrictedUntil && existingUser.restrictedUntil > new Date()) &&
      (existingUser.moderationStatus === 'ACTIVE' || existingUser.moderationStatus === 'WARNED');
    const currentState = (isRestricted ? 'RESTRICTED' : existingUser.moderationStatus) as UserState;

    // Validate state machine transition (API-002)
    const transitionResult = validateUserStateTransition(currentState, targetStatus, action);

    if (!transitionResult.valid) {
      return NextResponse.json({ error: transitionResult.error }, { status: 400 });
    }

    // Prepare update data
    const updateData: any = {
      moderationStatus: targetStatus,
      moderationNote: note ? `${note} (Reason: ${reason})` : `Reason: ${reason}`,
    };

    if (targetStatus === 'SUSPENDED') {
      updateData.suspendedUntil = parsedSuspendedUntil;
    } else if (targetStatus === 'ACTIVE') {
      updateData.suspendedUntil = null;
      updateData.restrictedUntil = null;
    } else if (targetStatus === 'RESTRICTED') {
      // Keep a warning on record; a restriction replaces any suspension or ban.
      updateData.moderationStatus = existingUser.moderationStatus === 'WARNED' ? 'WARNED' : 'ACTIVE';
      updateData.suspendedUntil = null;
      updateData.restrictedUntil = parsedRestrictedUntil;
    } else if (targetStatus === 'PENDING_DELETION') {
      updateData.deletedAt = new Date();
    }

    // Update user status
    const updatedUser = await prisma.user.update({
      where: { id },
      data: updateData,
    });

    // Automatically revoke sessions on suspension or ban (USR-006 & Checklist Item 4)
    if (targetStatus === 'SUSPENDED' || targetStatus === 'BANNED') {
      await prisma.session.deleteMany({
        where: { userId: id },
      });
    }

    // Close this user's open reports/cases so they drop out of the moderation queue.
    // No moderatorId: adminId is not a User row, which assignedModeratorId references.
    if (targetStatus === 'WARNED' || targetStatus === 'SUSPENDED' || targetStatus === 'BANNED') {
      await resolveOpenReportsForTarget(ReportTargetType.USER, id, ModerationCaseStatus.ACTION_TAKEN);
    }

    // Record Audit Log entry (AUD-001 - AUD-006)
    await logAuditEvent({
      adminId,
      action: `USER_STATUS_CHANGE_${targetStatus}`,
      targetType: 'USER',
      targetId: id,
      reason,
      note: note || null,
      previousState: {
        moderationStatus: existingUser.moderationStatus,
        suspendedUntil: existingUser.suspendedUntil,
        restrictedUntil: existingUser.restrictedUntil,
      },
      newState: {
        moderationStatus: targetStatus,
        suspendedUntil: updateData.suspendedUntil,
        restrictedUntil: updateData.restrictedUntil,
      },
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: req.headers.get('user-agent') || 'admin-client',
      requestId: req.headers.get('x-request-id') || undefined,
      outcome: 'SUCCESS',
    });

    // Sign a banned/suspended user out immediately, or lift that on any other status (item 7).
    await syncSanctionCache(id, updatedUser.moderationStatus, updatedUser.suspendedUntil);

    // In-app notice to the user (checklist item 6; best-effort). A banned user can't sign
    // in to read one, so a ban sends none.
    if (targetStatus === 'SUSPENDED') {
      await notifyAccountSuspended({ targetUserId: id, suspendedUntil: updatedUser.suspendedUntil, reason });
    } else if (targetStatus === 'WARNED') {
      await notifyAccountWarned({ targetUserId: id, reason });
    } else if (targetStatus === 'RESTRICTED' && parsedRestrictedUntil) {
      await notifyAccountRestricted({ targetUserId: id, restrictedUntil: parsedRestrictedUntil, reason });
    }

    return NextResponse.json({
      success: true,
      message: `User status changed to ${targetStatus}`,
      user: {
        id: updatedUser.id,
        moderationStatus: updatedUser.moderationStatus,
        suspendedUntil: updatedUser.suspendedUntil,
        restrictedUntil: updatedUser.restrictedUntil,
      },
    });
  } catch (error: any) {
    console.error('Error updating user status:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred while updating user status' },
      { status: 500 },
    );
  }
}
