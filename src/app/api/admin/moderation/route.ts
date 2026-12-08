import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import prisma from '@/lib/prisma/prisma';
import { ReportStatus, ReportTargetType } from '@/types/definitions';

/** 1 report = low, 2–4 = medium, 5+ = high. */
function priorityFromReportCount(count: number) {
  if (count >= 5) return 'high';
  if (count >= 2) return 'medium';
  return 'low';
}

async function topOpenReason(targetType: ReportTargetType, targetId: string) {
  const [top] = await prisma.report.groupBy({
    by: ['reason'],
    where: {
      targetType,
      targetId,
      status: { in: [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW] },
    },
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
    take: 1,
  });
  return top?.reason ?? 'OTHER';
}

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminPermission(req, 'reports.view');
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const type = searchParams.get('type');

  const targetTypeMap: Record<string, ReportTargetType> = {
    videos: ReportTargetType.VIDEO,
    video_comments: ReportTargetType.VIDEO_COMMENT,
    comments: ReportTargetType.COMMENT,
    posts: ReportTargetType.POST,
    channels: ReportTargetType.CHANNEL,
    marketplace: ReportTargetType.MARKETPLACE_LISTING,
    users: ReportTargetType.USER,
  };

  const targetType = targetTypeMap[type ?? 'videos'];
  if (!targetType) {
    return NextResponse.json({ error: 'Invalid type' }, { status: 400 });
  }

  const reports = await prisma.report.groupBy({
    by: ['targetId', 'targetType'],
    where: {
      targetType,
      status: { in: [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW] },
    },
    _count: { id: true },
    orderBy: { _count: { id: 'desc' } },
  });

  const openCases = await prisma.moderationCase.findMany({
    where: {
      targetType,
      targetId: { in: reports.map((r) => r.targetId) },
      status: { in: ['NEW', 'UNDER_REVIEW', 'ESCALATED'] },
    },
    select: { id: true, targetId: true, status: true, assignedModeratorId: true },
  });
  const caseByTarget = new Map(openCases.map((c) => [c.targetId, c]));

  const enriched = await Promise.all(
    reports.map(async (r) => {
      const reportCount = r._count.id;
      const priority = priorityFromReportCount(reportCount);
      const flaggedReason = await topOpenReason(r.targetType, r.targetId);
      const openCase = caseByTarget.get(r.targetId);
      const caseId = openCase?.id ?? null;
      const targetId = Number(r.targetId);

      switch (r.targetType) {
        case ReportTargetType.VIDEO: {
          const video = await prisma.video.findUnique({
            where: { id: targetId },
            include: { uploader: true },
          });
          if (!video) return null;
          return {
            id: targetId,
            type: 'videos',
            targetId,
            caseId,
            thumbnail: video.thumbnail ?? undefined,
            preview: video.title,
            reportCount,
            priority,
            flaggedReason,
            createdAt: video.createdAt.toISOString(),
            contentAuthor: `@${video.uploader.username}`,
          };
        }

        case ReportTargetType.COMMENT: {
          const comment = await prisma.comment.findUnique({
            where: { id: targetId },
            include: { user: true },
          });
          if (!comment) return null;
          return {
            id: targetId,
            type: 'comments',
            targetId,
            caseId,
            preview: comment.content,
            reportCount,
            priority,
            flaggedReason,
            createdAt: comment.createdAt.toISOString(),
            contentAuthor: `@${comment.user.username}`,
          };
        }

        case ReportTargetType.POST: {
          const post = await prisma.post.findUnique({
            where: { id: targetId },
            include: { user: true },
          });
          if (!post) return null;
          return {
            id: targetId,
            type: 'posts',
            targetId,
            caseId,
            preview: post.content ?? '',
            reportCount,
            priority,
            flaggedReason,
            createdAt: post.createdAt.toISOString(),
            contentAuthor: `@${post.user.username}`,
          };
        }

        case ReportTargetType.CHANNEL: {
          const channel = await prisma.channel.findUnique({
            where: { id: targetId },
            include: { owner: true },
          });
          if (!channel) return null;
          return {
            id: targetId,
            type: 'channels',
            targetId,
            caseId,
            thumbnail: channel.avatar ?? undefined,
            preview: channel.about ?? channel.name,
            reportCount,
            priority,
            flaggedReason,
            createdAt: channel.createdAt.toISOString(),
            contentAuthor: `@${channel.owner.username}`,
          };
        }

        case ReportTargetType.VIDEO_COMMENT: {
          const comment = await prisma.videoComment.findUnique({
            where: { id: targetId },
            include: { user: true },
          });
          if (!comment) return null;
          return {
            id: targetId,
            type: 'video_comments',
            targetId,
            caseId,
            thumbnail: comment.user.profilePhoto ?? undefined,
            preview: comment.content,
            reportCount,
            priority,
            flaggedReason,
            createdAt: comment.createdAt.toISOString(),
            contentAuthor: `@${comment.user.username}`,
          };
        }

        case ReportTargetType.MARKETPLACE_LISTING: {
          const listing = await prisma.marketplaceListing.findUnique({
            where: { id: targetId },
            include: {
              seller: true,
              images: { orderBy: { position: 'asc' }, take: 1 },
            },
          });
          if (!listing) return null;
          return {
            id: targetId,
            type: 'marketplace',
            targetId,
            caseId,
            thumbnail: listing.images[0]?.fileName ?? undefined,
            preview: listing.title,
            reportCount,
            priority,
            flaggedReason,
            createdAt: listing.createdAt.toISOString(),
            contentAuthor: `@${listing.seller.username}`,
          };
        }

        case ReportTargetType.USER: {
          const reportedUser = await prisma.user.findUnique({
            where: { id: r.targetId },
            select: {
              username: true,
              name: true,
              bio: true,
              profilePhoto: true,
              createdAt: true,
              moderationStatus: true,
            },
          });
          if (!reportedUser) return null;
          return {
            id: r.targetId,
            type: 'users',
            targetId: r.targetId,
            caseId,
            thumbnail: reportedUser.profilePhoto ?? undefined,
            preview: reportedUser.bio ?? reportedUser.name ?? reportedUser.username ?? '',
            reportCount,
            priority,
            flaggedReason,
            createdAt: reportedUser.createdAt.toISOString(),
            contentAuthor: `@${reportedUser.username}`,
            moderationStatus: reportedUser.moderationStatus,
          };
        }
      }
    }),
  );

  return NextResponse.json(enriched.filter(Boolean));
}
