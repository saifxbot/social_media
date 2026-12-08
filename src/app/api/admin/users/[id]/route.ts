import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { sanitizeUserRecord } from '@/lib/admin/rbac';
import { createAuditEntry } from '@/lib/admin/audit';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';
import { notifyAccountRestricted, notifyAccountSuspended } from '@/lib/notifications/moderationNotification';
import { UserModerationStatus } from '@prisma/client';

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.view');
  if (errorResponse) return errorResponse;

  try {
    const userId = params.id;

    const user = await prisma.user.findUnique({
      where: { id: userId },
      // Never send credentials to the browser, even to an admin.
      omit: { password: true, mfaSecret: true, googleRefreshToken: true },
      include: {
        sessions: {
          select: {
            id: true,
            expires: true,
          },
        },
        userViolations: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        moderationActions: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        reports: {
          orderBy: { createdAt: 'desc' },
          take: 10,
        },
        _count: {
          select: {
            post: true,
            videos: true,
            comments: true,
            channels: true,
            followers: true,
            following: true,
          },
        },
      },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const sanitizedUser = sanitizeUserRecord(user, auth!.admin.adminRole);

    return NextResponse.json({ user: sanitizedUser });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch user detail', details: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const userId = params.id;
  const body = await req.json();
  const { action, status, durationDays, reason, note, tag } = body;

  // Determine permission action
  let requiredPermission: any = 'users.suspend';
  if (status === 'BANNED' || action === 'BAN') {
    requiredPermission = 'users.ban';
  } else if (status === 'ACTIVE' || action === 'RESTORE') {
    requiredPermission = 'users.restore';
  } else if (tag) {
    requiredPermission = 'users.tag';
  }

  const { auth, errorResponse } = await requireAdminPermission(req, requiredPermission);
  if (errorResponse) return errorResponse;

  try {
    const existingUser = await prisma.user.findUnique({ where: { id: userId } });
    if (!existingUser) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    const previousState = {
      moderationStatus: existingUser.moderationStatus,
      suspendedUntil: existingUser.suspendedUntil,
      restrictedUntil: existingUser.restrictedUntil,
      moderationNote: existingUser.moderationNote,
    };

    let updateData: any = {};
    let auditAction = 'UPDATE_USER_STATUS';

    if (status === 'SUSPENDED' || action === 'SUSPEND') {
      if (!reason) {
        return NextResponse.json({ error: 'Standardized reason is required for suspension' }, { status: 400 });
      }
      const days = durationDays || 7;
      const suspendedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

      updateData = {
        moderationStatus: UserModerationStatus.SUSPENDED,
        suspendedUntil,
        moderationNote: note || null,
      };
      auditAction = 'SUSPEND_USER';

      // Revoke sessions on suspension (USR-006)
      await prisma.session.deleteMany({ where: { userId } });
    } else if (status === 'BANNED' || action === 'BAN') {
      if (!reason) {
        return NextResponse.json({ error: 'Standardized reason is required for permanent ban' }, { status: 400 });
      }
      updateData = {
        moderationStatus: UserModerationStatus.BANNED,
        suspendedUntil: null,
        moderationNote: note || null,
      };
      auditAction = 'BAN_USER';

      // Revoke sessions on ban
      await prisma.session.deleteMany({ where: { userId } });
    } else if (status === 'RESTRICTED' || action === 'RESTRICT') {
      const days = durationDays || 7;
      const restrictedUntil = new Date(Date.now() + days * 24 * 60 * 60 * 1000);

      // The restriction lives in restrictedUntil: UserModerationStatus has no RESTRICTED
      // value (writing one failed). It replaces any suspension or ban; a warning is kept.
      updateData = {
        moderationStatus:
          existingUser.moderationStatus === UserModerationStatus.WARNED
            ? UserModerationStatus.WARNED
            : UserModerationStatus.ACTIVE,
        suspendedUntil: null,
        restrictedUntil,
        moderationNote: note || null,
      };
      auditAction = 'RESTRICT_USER';
    } else if (status === 'ACTIVE' || action === 'RESTORE' || action === 'UNBAN') {
      updateData = {
        moderationStatus: UserModerationStatus.ACTIVE,
        suspendedUntil: null,
        restrictedUntil: null,
        moderationNote: note || null,
      };
      auditAction = 'RESTORE_USER';
    } else if (note || tag) {
      updateData = {
        moderationNote: note || existingUser.moderationNote,
      };
      auditAction = 'TAG_USER_NOTE';
    }

    const updatedUser = await prisma.user.update({
      where: { id: userId },
      data: updateData,
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: auditAction,
      targetType: 'USER',
      targetId: userId,
      reason: reason || 'User status update',
      note: note || null,
      previousState,
      newState: {
        moderationStatus: updatedUser.moderationStatus,
        suspendedUntil: updatedUser.suspendedUntil,
        restrictedUntil: updatedUser.restrictedUntil,
        moderationNote: updatedUser.moderationNote,
      },
      ipAddress,
      userAgent,
    });

    // Sign a banned/suspended user out immediately, or lift that on any other status (item 7).
    await syncSanctionCache(userId, updatedUser.moderationStatus, updatedUser.suspendedUntil);

    // In-app notice to the user (checklist item 6; best-effort). No notice for a ban:
    // a banned user can't sign in to read it.
    if (auditAction === 'SUSPEND_USER') {
      await notifyAccountSuspended({ targetUserId: userId, suspendedUntil: updatedUser.suspendedUntil, reason });
    } else if (auditAction === 'RESTRICT_USER' && updatedUser.restrictedUntil) {
      await notifyAccountRestricted({ targetUserId: userId, restrictedUntil: updatedUser.restrictedUntil, reason });
    }

    // Track user violation if suspension/ban
    if (auditAction === 'SUSPEND_USER' || auditAction === 'BAN_USER') {
      await prisma.userViolation.create({
        data: {
          userId,
          reason: 'OTHER',
          actionTaken: auditAction === 'BAN_USER' ? 'BAN_USER' : 'SUSPEND_USER',
        },
      });
    }

    return NextResponse.json({
      success: true,
      user: sanitizeUserRecord(updatedUser, auth!.admin.adminRole),
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to update user status', details: error.message }, { status: 500 });
  }
}
