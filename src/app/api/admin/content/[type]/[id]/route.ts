import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { ModerationStatus, ReportTargetType } from '@prisma/client';

export async function GET(
  req: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'content.view');
  if (errorResponse) return errorResponse;

  try {
    const { type, id } = params;
    let contentItem: any = null;

    if (type === 'video') {
      contentItem = await prisma.video.findUnique({
        where: { id: parseInt(id, 10) },
        include: {
          uploader: { select: { id: true, username: true, name: true, email: true } },
          transcodes: true,
          stats: true,
        },
      });
      // BigInt is not JSON-serializable and would 500 the whole response.
      if (contentItem) contentItem = { ...contentItem, fileSize: contentItem.fileSize?.toString() ?? null };
    } else if (type === 'post') {
      contentItem = await prisma.post.findUnique({
        where: { id: parseInt(id, 10) },
        include: {
          user: { select: { id: true, username: true, name: true, email: true } },
          visualMedia: true,
          comments: { take: 5 },
        },
      });
    } else if (type === 'comment') {
      contentItem = await prisma.comment.findUnique({
        where: { id: parseInt(id, 10) },
        include: {
          user: { select: { id: true, username: true, name: true, email: true } },
        },
      });
    } else if (type === 'channel') {
      contentItem = await prisma.channel.findUnique({
        where: { id: parseInt(id, 10) },
        include: {
          owner: { select: { id: true, username: true, name: true, email: true } },
        },
      });
    }

    if (!contentItem) {
      return NextResponse.json({ error: 'Content item not found' }, { status: 404 });
    }

    // Get report history for target
    const reports = await prisma.report.findMany({
      where: {
        targetType: type.toUpperCase() as ReportTargetType,
        targetId: String(parseInt(id, 10)),
      },
      include: {
        reporter: { select: { id: true, username: true } },
      },
    });

    return NextResponse.json({
      item: contentItem,
      content: contentItem,
      reports,
      reportCount: reports.length,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch content details', details: error.message }, { status: 500 });
  }
}

export async function PATCH(
  req: NextRequest,
  { params }: { params: { type: string; id: string } }
) {
  const { type, id } = params;
  const body = await req.json();
  const { action, reason, note, isAgeRestricted, isCommentsDisabled, isSensitive } = body;

  const requiredPermission = action === 'RESTORE' ? 'content.restore' : 'content.remove';
  const { auth, errorResponse } = await requireAdminPermission(req, requiredPermission);
  if (errorResponse) return errorResponse;

  try {
    const targetIdInt = parseInt(id, 10);
    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    let previousState: any = null;
    let newState: any = null;

    if (type === 'video') {
      const existingVideo = await prisma.video.findUnique({ where: { id: targetIdInt } });
      if (!existingVideo) return NextResponse.json({ error: 'Video not found' }, { status: 404 });

      previousState = existingVideo;
      let newModStatus: ModerationStatus = existingVideo.moderationStatus;

      if (action === 'REMOVE') newModStatus = ModerationStatus.REMOVED_BY_ADMIN;
      else if (action === 'HIDE') newModStatus = ModerationStatus.HIDDEN;
      else if (action === 'RESTRICT') newModStatus = ModerationStatus.RESTRICTED;
      else if (action === 'RESTORE') newModStatus = ModerationStatus.ACTIVE;

      const updatedVideo = await prisma.video.update({
        where: { id: targetIdInt },
        data: {
          moderationStatus: newModStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          moderationReason: reason || existingVideo.moderationReason,
          moderationSnapshot: JSON.stringify(existingVideo),
          removalType: action === 'REMOVE' ? 'MODERATOR_REMOVAL' : existingVideo.removalType,
          isAgeRestricted: isAgeRestricted !== undefined ? isAgeRestricted : existingVideo.isAgeRestricted,
          isCommentsDisabled: isCommentsDisabled !== undefined ? isCommentsDisabled : existingVideo.isCommentsDisabled,
          isSensitive: isSensitive !== undefined ? isSensitive : existingVideo.isSensitive,
        },
      });

      newState = updatedVideo;
    } else if (type === 'post') {
      const existingPost = await prisma.post.findUnique({ where: { id: targetIdInt } });
      if (!existingPost) return NextResponse.json({ error: 'Post not found' }, { status: 404 });

      previousState = existingPost;
      let newModStatus: ModerationStatus = existingPost.moderationStatus;

      if (action === 'REMOVE') newModStatus = ModerationStatus.REMOVED_BY_ADMIN;
      else if (action === 'HIDE') newModStatus = ModerationStatus.HIDDEN;
      else if (action === 'RESTRICT') newModStatus = ModerationStatus.RESTRICTED;
      else if (action === 'RESTORE') newModStatus = ModerationStatus.ACTIVE;

      const updatedPost = await prisma.post.update({
        where: { id: targetIdInt },
        data: {
          moderationStatus: newModStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          moderationReason: reason || existingPost.moderationReason,
          moderationSnapshot: JSON.stringify(existingPost),
          removalType: action === 'REMOVE' ? 'MODERATOR_REMOVAL' : existingPost.removalType,
        },
      });

      newState = updatedPost;
    } else if (type === 'comment') {
      const existingComment = await prisma.comment.findUnique({ where: { id: targetIdInt } });
      if (!existingComment) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });

      previousState = existingComment;
      let newModStatus: ModerationStatus = existingComment.moderationStatus;

      if (action === 'REMOVE') newModStatus = ModerationStatus.REMOVED_BY_ADMIN;
      else if (action === 'RESTORE') newModStatus = ModerationStatus.ACTIVE;

      const updatedComment = await prisma.comment.update({
        where: { id: targetIdInt },
        data: {
          moderationStatus: newModStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          moderationSnapshot: JSON.stringify(existingComment),
        },
      });

      newState = updatedComment;
    } else if (type === 'video_comment') {
      const existingComment = await prisma.videoComment.findUnique({ where: { id: targetIdInt } });
      if (!existingComment) return NextResponse.json({ error: 'Comment not found' }, { status: 404 });

      previousState = existingComment;
      let newModStatus: ModerationStatus = existingComment.moderationStatus;

      if (action === 'REMOVE') newModStatus = ModerationStatus.REMOVED_BY_ADMIN;
      else if (action === 'RESTORE') newModStatus = ModerationStatus.ACTIVE;

      newState = await prisma.videoComment.update({
        where: { id: targetIdInt },
        data: {
          moderationStatus: newModStatus,
          moderatedAt: new Date(),
          moderatedBy: auth!.admin.id,
          moderationSnapshot: JSON.stringify(existingComment),
        },
      });
    } else {
      return NextResponse.json({ error: `Unsupported content type: ${type}` }, { status: 400 });
    }

    // Record audit entry
    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `${action}_CONTENT`,
      targetType: type.toUpperCase(),
      targetId: id,
      reason: reason || `Moderator performed ${action} on ${type}`,
      note: note || null,
      previousState,
      newState,
      ipAddress,
      userAgent,
    });

    // Record moderation action history
    await prisma.moderationAction.create({
      data: {
        actionType: action === 'REMOVE' ? 'DELETE_CONTENT' : action === 'RESTORE' ? 'RESTORE_CONTENT' : 'HIDE_CONTENT',
        targetType: type.toUpperCase() as ReportTargetType,
        targetId: id,
        moderatorId: auth!.admin.id,
        note: note || reason || null,
      },
    });

    return NextResponse.json({
      success: true,
      action,
      newState,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to apply content moderation action', details: error.message }, { status: 500 });
  }
}
