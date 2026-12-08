import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import prisma from '@/lib/prisma/prisma';
import { ReportTargetType, ReportStatus } from '@/types/definitions';

// Prevent static prerendering - this route requires database access
export const dynamic = 'force-dynamic';

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminPermission(req, 'reports.view');
  if (errorResponse) return errorResponse;

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);

  const openStatuses = [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW];

  const [totalReports, openGroups, pendingReviewReports, resolvedTodayReports] = await Promise.all([
    prisma.report.count(),

    // High priority = targets with 5+ open reports (same rule as the queue).
    prisma.report.groupBy({
      by: ['targetId', 'targetType'],
      where: { status: { in: openStatuses } },
      _count: { id: true },
    }),

    prisma.report.count({
      where: { status: { in: openStatuses } },
    }),

    prisma.report.count({
      where: {
        status: { in: [ReportStatus.RESOLVED, ReportStatus.DISMISSED] },
        reviewedAt: { gte: todayStart },
      },
    }),
  ]);

  const highPriorityReports = openGroups.filter((g) => g._count.id >= 5).length;

  const countsByType = await prisma.report.groupBy({
    by: ['targetType'],
    where: {
      status: { in: [ReportStatus.PENDING, ReportStatus.UNDER_REVIEW] },
    },
    _count: { id: true },
  });

  const tabCounts = {
    videos: 0,
    comments: 0,
    posts: 0,
    channels: 0,
    video_comments: 0,
    marketplace: 0,
    users: 0,
  };

  countsByType.forEach((c) => {
    if (c.targetType === ReportTargetType.VIDEO) tabCounts.videos = c._count.id;
    if (c.targetType === ReportTargetType.COMMENT) tabCounts.comments = c._count.id;
    if (c.targetType === ReportTargetType.POST) tabCounts.posts = c._count.id;
    if (c.targetType === ReportTargetType.CHANNEL) tabCounts.channels = c._count.id;
    if (c.targetType === ReportTargetType.VIDEO_COMMENT) tabCounts.video_comments = c._count.id;
    if (c.targetType === ReportTargetType.MARKETPLACE_LISTING) tabCounts.marketplace = c._count.id;
    if (c.targetType === ReportTargetType.USER) tabCounts.users = c._count.id;
  });

  return NextResponse.json({
    totalReports,
    highPriorityReports,
    pendingReviewReports,
    resolvedTodayReports,
    tabCounts,
  });
}
