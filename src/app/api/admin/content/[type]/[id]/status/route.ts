import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getAuthenticatedAdmin } from '@/lib/admin/middleware-auth';
import { hasPermission, type PermissionAction } from '@/lib/admin/rbac';
import { validateContentStateTransition, ContentState } from '@/lib/stateMachine';
import { logAuditEvent } from '@/lib/audit';
import { notifyContentRemoved } from '@/lib/notifications/moderationNotification';

export async function PATCH(
  req: NextRequest,
  { params }: { params: { type: string; id: string } },
) {
  try {
    // Identity and role come from the authenticated admin session, never from request
    // headers: those are client-controlled (and used to default to super_admin).
    const authenticated = await getAuthenticatedAdmin(req);
    if (!authenticated) {
      return NextResponse.json({ error: 'Unauthorized', code: 'AUTH_REQUIRED' }, { status: 401 });
    }
    const adminId = authenticated.admin.id;
    const adminRole = authenticated.admin.adminRole;
    const { type, id } = params;
    const numId = parseInt(id, 10);

    const body = await req.json();
    const {
      action,
      newStatus,
      reason,
      removalType = 'MODERATOR_REMOVAL',
      note,
      // Video specific optional flags
      isAgeRestricted,
      isCommentsDisabled,
      isSensitive,
    } = body;

    // Video flags-only save (CNT-005): change age restriction / comments / sensitive
    // without touching moderationStatus, so an ACTIVE video can be flagged and stay live.
    if (action === 'UPDATE_SETTINGS') {
      if (type.toLowerCase() !== 'video') {
        return NextResponse.json({ error: 'Settings can only be updated on videos' }, { status: 400 });
      }
      if (!hasPermission(adminRole, 'content.remove')) {
        return NextResponse.json(
          { error: `Forbidden: Admin role '${adminRole}' lacks permission 'content.remove'` },
          { status: 403 },
        );
      }

      const currentVideo = await prisma.video.findUnique({ where: { id: numId } });
      if (!currentVideo) {
        return NextResponse.json({ error: `Content ${type} not found` }, { status: 404 });
      }

      const settingsData: { isAgeRestricted?: boolean; isCommentsDisabled?: boolean; isSensitive?: boolean } = {};
      if (typeof isAgeRestricted === 'boolean') settingsData.isAgeRestricted = isAgeRestricted;
      if (typeof isCommentsDisabled === 'boolean') settingsData.isCommentsDisabled = isCommentsDisabled;
      if (typeof isSensitive === 'boolean') settingsData.isSensitive = isSensitive;
      if (Object.keys(settingsData).length === 0) {
        return NextResponse.json({ error: 'No video settings provided' }, { status: 400 });
      }

      const updatedVideo = await prisma.video.update({ where: { id: numId }, data: settingsData });

      await logAuditEvent({
        adminId,
        action: 'CONTENT_SETTINGS_UPDATED',
        targetType: type.toUpperCase(),
        targetId: id,
        reason: reason || 'VIDEO_SETTINGS_UPDATED',
        note: note || null,
        previousState: {
          isAgeRestricted: currentVideo.isAgeRestricted,
          isCommentsDisabled: currentVideo.isCommentsDisabled,
          isSensitive: currentVideo.isSensitive,
        },
        newState: settingsData,
        ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
        userAgent: req.headers.get('user-agent') || 'admin-client',
        requestId: req.headers.get('x-request-id') || undefined,
        outcome: 'SUCCESS',
      });

      return NextResponse.json({
        success: true,
        message: 'Video settings saved',
        item: { ...updatedVideo, fileSize: updatedVideo.fileSize?.toString() ?? null },
      });
    }

    let targetStatus: ContentState = newStatus;
    if (action === 'HIDE') targetStatus = 'HIDDEN';
    else if (action === 'RESTRICT') targetStatus = 'RESTRICTED';
    else if (action === 'REMOVE') targetStatus = 'REMOVED_BY_ADMIN';
    else if (action === 'RESTORE') targetStatus = 'ACTIVE';

    if (!targetStatus) {
      return NextResponse.json({ error: 'Missing target status or valid action' }, { status: 400 });
    }

    // Policy reason check for removal/restriction (CNT-004)
    if ((targetStatus === 'REMOVED_BY_ADMIN' || targetStatus === 'HIDDEN') && (!reason || !reason.trim())) {
      return NextResponse.json(
        { error: 'A standardized policy reason is required for content moderation action' },
        { status: 400 },
      );
    }

    // Permission enforcement per action (CNT-003). Hide/restrict ≡ remove gate.
    let requiredPermission: PermissionAction = 'content.view';
    if (targetStatus === 'HIDDEN' || targetStatus === 'RESTRICTED' || targetStatus === 'REMOVED_BY_ADMIN') {
      requiredPermission = 'content.remove';
    } else if (targetStatus === 'ACTIVE') {
      requiredPermission = 'content.restore';
    }

    if (!hasPermission(adminRole, requiredPermission)) {
      return NextResponse.json(
        { error: `Forbidden: Admin role '${adminRole}' lacks permission '${requiredPermission}'` },
        { status: 403 },
      );
    }

    const itemType = type.toLowerCase();
    let currentItem: any = null;
    let updateFn: any = null;

    if (itemType === 'post') {
      currentItem = await prisma.post.findUnique({ where: { id: numId } });
      updateFn = (data: any) => prisma.post.update({ where: { id: numId }, data });
    } else if (itemType === 'video') {
      currentItem = await prisma.video.findUnique({ where: { id: numId } });
      updateFn = (data: any) => prisma.video.update({ where: { id: numId }, data });
    } else if (itemType === 'comment') {
      currentItem = await prisma.comment.findUnique({ where: { id: numId } });
      updateFn = (data: any) => prisma.comment.update({ where: { id: numId }, data });
    } else if (itemType === 'video_comment') {
      currentItem = await prisma.videoComment.findUnique({ where: { id: numId } });
      updateFn = (data: any) => prisma.videoComment.update({ where: { id: numId }, data });
    } else if (itemType === 'channel') {
      currentItem = await prisma.channel.findUnique({ where: { id: numId } });
      updateFn = (data: any) => prisma.channel.update({ where: { id: numId }, data });
    }

    if (!currentItem) {
      return NextResponse.json({ error: `Content ${type} not found` }, { status: 404 });
    }

    // Validate state machine transition (API-002)
    const transitionResult = validateContentStateTransition(
      currentItem.moderationStatus as ContentState,
      targetStatus,
    );

    if (!transitionResult.valid) {
      return NextResponse.json({ error: transitionResult.error }, { status: 400 });
    }

    // Build update object & preserve moderation snapshot (CNT-004)
    const updateData: any = {
      moderationStatus: targetStatus,
      moderatedAt: new Date(),
      moderatedBy: adminId,
      removalType,
    };

    if (targetStatus === 'REMOVED_BY_ADMIN' || targetStatus === 'HIDDEN') {
      // Create immutable snapshot at time of removal/hide
      updateData.moderationSnapshot = JSON.stringify({
        contentAtRemoval: currentItem.content || currentItem.title || currentItem.name,
        snapshotDate: new Date().toISOString(),
        originalItem: currentItem,
      });
    }

    // Video specific settings (CNT-005)
    if (itemType === 'video') {
      if (typeof isAgeRestricted === 'boolean') updateData.isAgeRestricted = isAgeRestricted;
      if (typeof isCommentsDisabled === 'boolean') updateData.isCommentsDisabled = isCommentsDisabled;
      if (typeof isSensitive === 'boolean') updateData.isSensitive = isSensitive;
    }

    const updatedItem = await updateFn(updateData);

    // Record Audit Log (CNT-007: Restoring content creates a NEW audit entry without deleting original)
    await logAuditEvent({
      adminId,
      action: `CONTENT_STATUS_CHANGE_${targetStatus}`,
      targetType: type.toUpperCase(),
      targetId: id,
      reason: reason || 'CONTENT_RESTORED',
      note: note || null,
      previousState: {
        moderationStatus: currentItem.moderationStatus,
        moderatedAt: currentItem.moderatedAt,
      },
      newState: {
        moderationStatus: targetStatus,
        removalType,
        moderatedAt: updateData.moderatedAt,
      },
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: req.headers.get('user-agent') || 'admin-client',
      requestId: req.headers.get('x-request-id') || undefined,
      outcome: 'SUCCESS',
    });

    // Tell the owner their content was taken down (checklist item 6; best-effort).
    const REMOVAL_STATUSES: ContentState[] = ['HIDDEN', 'REMOVED_BY_ADMIN', 'DELETED', 'SUSPENDED'];
    if (REMOVAL_STATUSES.includes(targetStatus) && currentItem.moderationStatus !== targetStatus) {
      const ownerId: string | undefined =
        itemType === 'video' ? currentItem.uploaderId : itemType === 'channel' ? currentItem.ownerId : currentItem.userId;
      if (ownerId) {
        await notifyContentRemoved({
          targetUserId: ownerId,
          kind: itemType === 'video_comment' ? 'comment' : (itemType as 'post' | 'video' | 'comment' | 'channel'),
          contentId: numId,
          reason,
        });
      }
    }

    return NextResponse.json({
      success: true,
      message: `Content ${type} status updated to ${targetStatus}`,
      // Video.fileSize is a BigInt, which would otherwise 500 this response after the update succeeded.
      item: itemType === 'video' ? { ...updatedItem, fileSize: updatedItem.fileSize?.toString() ?? null } : updatedItem,
    });
  } catch (error: any) {
    console.error('Error updating content status:', error);
    return NextResponse.json(
      { error: 'An unexpected error occurred while updating content status' },
      { status: 500 },
    );
  }
}
