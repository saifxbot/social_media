import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { ModerationStatus } from '@prisma/client';
import { notifyContentRemoved } from '@/lib/notifications/moderationNotification';
import { REPORT_TARGET_KIND, reportTargetOwnerId } from '@/lib/moderation/reportCases';

/** Moderation status each bulk action sets. Anything else is rejected rather than defaulting to HIDDEN. */
const BULK_ACTION_STATUS: Record<string, ModerationStatus> = {
  HIDE: ModerationStatus.HIDDEN,
  RESTRICT: ModerationStatus.RESTRICTED,
  REMOVE: ModerationStatus.REMOVED_BY_ADMIN,
  DELETE: ModerationStatus.REMOVED_BY_ADMIN,
  RESTORE: ModerationStatus.ACTIVE,
};

const BULK_TARGET_TYPES: Record<string, 'VIDEO' | 'POST' | 'COMMENT' | 'VIDEO_COMMENT' | 'CHANNEL'> = {
  video: 'VIDEO',
  videos: 'VIDEO',
  post: 'POST',
  posts: 'POST',
  comment: 'COMMENT',
  comments: 'COMMENT',
  video_comment: 'VIDEO_COMMENT',
  video_comments: 'VIDEO_COMMENT',
  channel: 'CHANNEL',
  channels: 'CHANNEL',
};

export async function POST(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'content.bulk');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    let { action, contentType, targetIds, items, reason, confirm, isPreview } = body;

    // Handle `items: [{ type, id }]` payload format sent by ContentManagement UI
    if (Array.isArray(items) && items.length > 0) {
      if (!targetIds) {
        targetIds = items.map((item: any) => item.id);
      }
      if (!contentType && items[0]?.type) {
        contentType = items[0].type;
      }
    }

    // Determine confirm flag
    if (confirm === undefined && isPreview !== undefined) {
      confirm = !isPreview;
    }
    if (confirm === undefined) {
      confirm = true; // Default to true if not previewing
    }

    if (!action || !contentType || !Array.isArray(targetIds) || targetIds.length === 0) {
      return NextResponse.json(
        { error: 'action, contentType, and non-empty targetIds array are required' },
        { status: 400 }
      );
    }

    // Every action used to fall through to HIDDEN, so a bulk "Restore" hid content.
    const newStatus = BULK_ACTION_STATUS[String(action).toUpperCase()];
    if (!newStatus) {
      return NextResponse.json(
        { error: `Unknown bulk action '${action}'. Use one of: ${Object.keys(BULK_ACTION_STATUS).join(', ')}` },
        { status: 400 },
      );
    }
    const isRestore = newStatus === ModerationStatus.ACTIVE;

    // Preview mode
    if (!confirm) {
      return NextResponse.json({
        preview: true,
        action,
        contentType,
        affectedRecordCount: targetIds.length,
        targetIds,
        warning: `You are about to perform bulk '${action}' on ${targetIds.length} ${contentType} records. Send confirm: true to execute.`,
      });
    }

    if (!reason) {
      return NextResponse.json({ error: 'Policy reason required for destructive bulk action' }, { status: 400 });
    }

    const numericIds = targetIds.map((id: any) => parseInt(String(id), 10)).filter((n: number) => !isNaN(n));
    let affectedCount = 0;
    const typeLower = String(contentType).toLowerCase();

    if (typeLower === 'video' || typeLower === 'videos') {
      const result = await prisma.video.updateMany({
        where: { id: { in: numericIds } },
        data: {
          moderationStatus: newStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          removalType: isRestore ? null : 'BULK_MODERATOR_REMOVAL',
        },
      });
      affectedCount = result.count;
    } else if (typeLower === 'post' || typeLower === 'posts') {
      const result = await prisma.post.updateMany({
        where: { id: { in: numericIds } },
        data: {
          moderationStatus: newStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          removalType: isRestore ? null : 'BULK_MODERATOR_REMOVAL',
        },
      });
      affectedCount = result.count;
    } else if (typeLower === 'comment' || typeLower === 'comments') {
      const result = await prisma.comment.updateMany({
        where: { id: { in: numericIds } },
        data: {
          moderationStatus: newStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
        },
      });
      affectedCount = result.count;
    } else if (typeLower === 'video_comment' || typeLower === 'video_comments') {
      const result = await prisma.videoComment.updateMany({
        where: { id: { in: numericIds } },
        data: {
          moderationStatus: newStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
        },
      });
      affectedCount = result.count;
    } else if (typeLower === 'channel' || typeLower === 'channels') {
      const result = await prisma.channel.updateMany({
        where: { id: { in: numericIds } },
        data: {
          moderationStatus: newStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
        },
      });
      affectedCount = result.count;
    }

    // In-app notice to each owner whose content was taken down (checklist item 6; best-effort).
    const bulkTargetType = BULK_TARGET_TYPES[typeLower];
    if (bulkTargetType && ['HIDE', 'REMOVE', 'DELETE'].includes(String(action).toUpperCase()) && affectedCount > 0) {
      for (const contentId of numericIds) {
        const ownerId = await reportTargetOwnerId(bulkTargetType, String(contentId)).catch(() => null);
        if (ownerId) {
          await notifyContentRemoved({
            targetUserId: ownerId,
            kind: REPORT_TARGET_KIND[bulkTargetType],
            contentId,
            reason,
          });
        }
      }
    }

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `BULK_${action}_${String(contentType).toUpperCase()}`,
      targetType: String(contentType).toUpperCase(),
      targetId: `BULK_${targetIds.length}`,
      reason,
      note: `Executed bulk ${action} on ${affectedCount} ${contentType} records`,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      affectedCount,
      message: `Successfully executed bulk ${action} on ${affectedCount} records`,
    });
  } catch (error: any) {
    console.error('Error executing bulk action:', error);
    return NextResponse.json({ error: 'Bulk action failed', details: error.message }, { status: 500 });
  }
}
