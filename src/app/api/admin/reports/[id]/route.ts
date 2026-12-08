import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { ModerationCaseStatus, ModerationStatus, UserModerationStatus } from '@prisma/client';
import { notifyAccountSuspended, notifyContentRemoved } from '@/lib/notifications/moderationNotification';
import { REPORT_TARGET_KIND, reportTargetOwnerId } from '@/lib/moderation/reportCases';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';

async function loadTargetPreview(targetType: string, targetId: string) {
  if (targetType === 'USER') {
    const u = await prisma.user.findUnique({
      where: { id: targetId },
      select: {
        id: true,
        username: true,
        name: true,
        bio: true,
        profilePhoto: true,
        createdAt: true,
        moderationStatus: true,
        _count: { select: { post: true, followers: true } },
      },
    });
    if (!u) return null;
    return {
      preview: u.bio ?? u.name ?? u.username ?? '',
      thumbnail: u.profilePhoto,
      contentAuthor: `@${u.username}`,
      createdAt: u.createdAt.toISOString(),
      ownerId: u.id,
      moderationStatus: u.moderationStatus,
      stats: { posts: u._count.post, followers: u._count.followers },
    };
  }

  const id = Number(targetId);
  if (!Number.isSafeInteger(id) || id <= 0) return null;

  if (targetType === 'POST') {
    const post = await prisma.post.findUnique({
      where: { id },
      include: { user: { select: { id: true, username: true, createdAt: true, moderationStatus: true } } },
    });
    if (!post) return null;
    return {
      preview: post.content ?? '',
      contentAuthor: `@${post.user.username}`,
      createdAt: post.createdAt.toISOString(),
      ownerId: post.userId,
      moderationStatus: post.moderationStatus,
      memberSince: post.user.createdAt.toISOString(),
      ownerModerationStatus: post.user.moderationStatus,
    };
  }

  if (targetType === 'VIDEO') {
    const video = await prisma.video.findUnique({
      where: { id },
      include: { uploader: { select: { id: true, username: true, createdAt: true, moderationStatus: true } } },
    });
    if (!video) return null;
    return {
      preview: video.title,
      thumbnail: video.thumbnail,
      contentAuthor: `@${video.uploader.username}`,
      createdAt: video.createdAt.toISOString(),
      ownerId: video.uploaderId,
      moderationStatus: video.moderationStatus,
      memberSince: video.uploader.createdAt.toISOString(),
      ownerModerationStatus: video.uploader.moderationStatus,
    };
  }

  if (targetType === 'COMMENT') {
    const comment = await prisma.comment.findUnique({
      where: { id },
      include: { user: { select: { id: true, username: true, createdAt: true, moderationStatus: true } } },
    });
    if (!comment) return null;
    return {
      preview: comment.content,
      contentAuthor: `@${comment.user.username}`,
      createdAt: comment.createdAt.toISOString(),
      ownerId: comment.userId,
      moderationStatus: comment.moderationStatus,
      memberSince: comment.user.createdAt.toISOString(),
      ownerModerationStatus: comment.user.moderationStatus,
    };
  }

  if (targetType === 'VIDEO_COMMENT') {
    const comment = await prisma.videoComment.findUnique({
      where: { id },
      include: { user: { select: { id: true, username: true, createdAt: true, moderationStatus: true } } },
    });
    if (!comment) return null;
    return {
      preview: comment.content,
      contentAuthor: `@${comment.user.username}`,
      createdAt: comment.createdAt.toISOString(),
      ownerId: comment.userId,
      moderationStatus: comment.moderationStatus,
      memberSince: comment.user.createdAt.toISOString(),
      ownerModerationStatus: comment.user.moderationStatus,
    };
  }

  if (targetType === 'CHANNEL') {
    const channel = await prisma.channel.findUnique({
      where: { id },
      include: { owner: { select: { id: true, username: true, createdAt: true, moderationStatus: true } } },
    });
    if (!channel) return null;
    return {
      preview: channel.about ?? channel.name,
      thumbnail: channel.avatar,
      contentAuthor: `@${channel.owner.username}`,
      createdAt: channel.createdAt.toISOString(),
      ownerId: channel.ownerId,
      moderationStatus: channel.moderationStatus,
      memberSince: channel.owner.createdAt.toISOString(),
      ownerModerationStatus: channel.owner.moderationStatus,
    };
  }

  if (targetType === 'MARKETPLACE_LISTING') {
    const listing = await prisma.marketplaceListing.findUnique({
      where: { id },
      include: {
        seller: { select: { id: true, username: true, createdAt: true, moderationStatus: true } },
        images: { orderBy: { position: 'asc' }, take: 1 },
      },
    });
    if (!listing) return null;
    return {
      preview: listing.title,
      thumbnail: listing.images[0]?.fileName,
      contentAuthor: `@${listing.seller.username}`,
      createdAt: listing.createdAt.toISOString(),
      ownerId: listing.sellerId,
      memberSince: listing.seller.createdAt.toISOString(),
      ownerModerationStatus: listing.seller.moderationStatus,
    };
  }

  return null;
}

export async function GET(req: NextRequest, { params }: { params: { id: string } }) {
  const { errorResponse } = await requireAdminPermission(req, 'reports.view');
  if (errorResponse) return errorResponse;

  try {
    const caseId = parseInt(params.id, 10);
    if (!Number.isFinite(caseId)) {
      return NextResponse.json({ error: 'Invalid case id' }, { status: 400 });
    }

    const modCase = await prisma.moderationCase.findUnique({
      where: { id: caseId },
      include: {
        assignedModerator: { select: { id: true, username: true, name: true } },
        reports: {
          include: {
            reporter: { select: { id: true, username: true, name: true } },
          },
          orderBy: { createdAt: 'desc' },
        },
      },
    });

    if (!modCase) {
      return NextResponse.json({ error: 'Moderation case not found' }, { status: 404 });
    }

    const target = await loadTargetPreview(modCase.targetType, modCase.targetId);
    const ownerId = target?.ownerId ?? (await reportTargetOwnerId(modCase.targetType, modCase.targetId).catch(() => null));

    const violations = ownerId
      ? await prisma.userViolation.findMany({
          where: { userId: ownerId },
          orderBy: { createdAt: 'desc' },
          take: 20,
        })
      : [];

    return NextResponse.json({
      case: modCase,
      target,
      violations,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch case detail', details: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'reports.resolve');
  if (errorResponse) return errorResponse;

  try {
    const caseId = parseInt(params.id, 10);
    const body = await req.json();
    const { outcome, policyReason, note, suspensionDays } = body;

    if (!outcome || !policyReason) {
      return NextResponse.json(
        { error: 'Decision outcome and policy reason are required (RPT-008)' },
        { status: 400 },
      );
    }

    const modCase = await prisma.moderationCase.findUnique({
      where: { id: caseId },
      include: { reports: true },
    });

    if (!modCase) {
      return NextResponse.json({ error: 'Moderation case not found' }, { status: 404 });
    }

    let finalCaseStatus = ModerationCaseStatus.ACTION_TAKEN;
    const targetType = modCase.targetType;
    const targetId = modCase.targetId;
    const targetIdInt = parseInt(targetId, 10);

    const affectedUserId =
      targetType === 'USER' ? targetId : await reportTargetOwnerId(targetType, targetId).catch(() => null);
    const isSanction = outcome === 'TEMPORARY_SUSPENSION' || outcome === 'PERMANENT_BAN';
    if (isSanction && !affectedUserId) {
      return NextResponse.json({ error: 'Could not find the user to sanction for this case' }, { status: 400 });
    }
    const suspendedUntil =
      outcome === 'TEMPORARY_SUSPENSION' ? new Date(Date.now() + (suspensionDays || 7) * 24 * 60 * 60 * 1000) : null;

    if (outcome === 'NO_VIOLATION') {
      finalCaseStatus = ModerationCaseStatus.NO_VIOLATION;
    } else if (outcome === 'ESCALATION') {
      finalCaseStatus = ModerationCaseStatus.ESCALATED;
    } else if (outcome === 'CONTENT_REMOVAL' || outcome === 'CONTENT_HIDE') {
      const status =
        outcome === 'CONTENT_HIDE' ? ModerationStatus.HIDDEN : ModerationStatus.REMOVED_BY_ADMIN;
      if (targetType === 'VIDEO') {
        await prisma.video.update({
          where: { id: targetIdInt },
          data: { moderationStatus: status },
        });
      } else if (targetType === 'POST') {
        await prisma.post.update({
          where: { id: targetIdInt },
          data: { moderationStatus: status },
        });
      } else if (targetType === 'COMMENT') {
        await prisma.comment.update({
          where: { id: targetIdInt },
          data: {
            moderationStatus: status,
            ...(outcome === 'CONTENT_HIDE' ? { content: '[Hidden by moderation]' } : {}),
          },
        });
      } else if (targetType === 'VIDEO_COMMENT') {
        await prisma.videoComment.update({
          where: { id: targetIdInt },
          data: { moderationStatus: status },
        });
      } else if (targetType === 'CHANNEL') {
        await prisma.channel.update({
          where: { id: targetIdInt },
          data: { moderationStatus: status },
        });
      } else if (targetType === 'VIDEO_COMMENT') {
        await prisma.videoComment.update({
          where: { id: targetIdInt },
          data: { moderationStatus: ModerationStatus.REMOVED_BY_ADMIN },
        });
      } else if (targetType === 'CHANNEL') {
        await prisma.channel.update({
          where: { id: targetIdInt },
          data: { moderationStatus: ModerationStatus.REMOVED_BY_ADMIN },
        });
      }
    } else if (isSanction && affectedUserId) {
      const isBan = outcome === 'PERMANENT_BAN';

      await prisma.user.update({
        where: { id: affectedUserId },
        data: {
          moderationStatus: isBan ? UserModerationStatus.BANNED : UserModerationStatus.SUSPENDED,
          suspendedUntil,
          moderationNote: note || policyReason,
        },
      });

      await prisma.session.deleteMany({ where: { userId: affectedUserId } });
      await syncSanctionCache(
        affectedUserId,
        isBan ? UserModerationStatus.BANNED : UserModerationStatus.SUSPENDED,
        suspendedUntil,
      );
    }

    // Escalation keeps reports open so the case stays in the work queue.
    if (outcome === 'ESCALATION') {
      const updatedCase = await prisma.moderationCase.update({
        where: { id: caseId },
        data: {
          status: finalCaseStatus,
          assignedModeratorId: auth!.admin.id,
          priorityScore: Math.max(modCase.priorityScore, 70),
        },
      });
      await createAuditEntry({
        adminId: auth!.admin.id,
        action: `RESOLVE_REPORT_CASE_${outcome}`,
        targetType: targetType,
        targetId: targetId,
        reason: policyReason,
        note: note || null,
        ipAddress: req.headers.get('x-forwarded-for') || req.ip || null,
        userAgent: req.headers.get('user-agent') || null,
      });
      return NextResponse.json({ success: true, case: updatedCase, outcome });
    }

    const reportStatus = outcome === 'NO_VIOLATION' ? 'DISMISSED' : 'RESOLVED';

    const updatedCase = await prisma.moderationCase.update({
      where: { id: caseId },
      data: {
        status: finalCaseStatus,
        assignedModeratorId: auth!.admin.id,
      },
    });

    await prisma.report.updateMany({
      where: { caseId },
      data: {
        status: reportStatus,
        reviewedAt: new Date(),
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `RESOLVE_REPORT_CASE_${outcome}`,
      targetType: targetType,
      targetId: targetId,
      reason: policyReason,
      note: note || null,
      ipAddress,
      userAgent,
    });

    let noticeSent = false;
    if (
      (outcome === 'CONTENT_REMOVAL' || outcome === 'CONTENT_HIDE') &&
      affectedUserId &&
      (targetType === 'VIDEO' ||
        targetType === 'POST' ||
        targetType === 'COMMENT' ||
        targetType === 'VIDEO_COMMENT' ||
        targetType === 'CHANNEL')
    ) {
      await notifyContentRemoved({
        targetUserId: affectedUserId,
        kind: REPORT_TARGET_KIND[targetType as keyof typeof REPORT_TARGET_KIND],
        contentId: targetIdInt,
        reason: policyReason,
      });
      noticeSent = true;
    } else if (outcome === 'TEMPORARY_SUSPENSION' && affectedUserId) {
      await notifyAccountSuspended({ targetUserId: affectedUserId, suspendedUntil, reason: policyReason });
      noticeSent = true;
    }

    if (noticeSent && affectedUserId) {
      await prisma.adminNotificationLog.create({
        data: {
          userId: affectedUserId,
          type: outcome,
          channel: 'IN_APP',
          templateId: `NOTIF_${outcome}`,
          variables: JSON.stringify({ policyReason, note }),
          status: 'DELIVERED',
        },
      });
    }

    return NextResponse.json({
      success: true,
      case: updatedCase,
      outcome,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to record decision', details: error.message }, { status: 500 });
  }
}
