import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { getModerationEffectivenessMetrics } from '@/lib/analytics/moderation-effectiveness';
import { getEventPipelineHealth } from '@/lib/analytics/event-pipeline-health';
import { getLateArrivingEventsMetric } from '@/lib/analytics/late-arriving-events';
import { getEventAcceptanceRate } from '@/lib/analytics/event-acceptance-rate';
import { getRequiredFieldCompleteness } from '@/lib/analytics/required-field-completeness';
import { getDuplicateEventRate } from '@/lib/analytics/duplicate-event-rate';
import { getPageLoadTimeMetric } from '@/lib/analytics/page-load-time';
import { getDashboardFreshness } from '@/lib/analytics/dashboard-freshness';
import { getSchemaDriftMetric } from '@/lib/analytics/schema-drift-metric';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'analytics.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const period = searchParams.get('period') || '7d';

    const now = new Date();
    let startDate = new Date();
    if (period === 'today') {
      startDate.setHours(0, 0, 0, 0);
    } else if (period === '30d') {
      startDate.setDate(now.getDate() - 30);
    } else {
      // default 7d
      startDate.setDate(now.getDate() - 7);
    }

    // User Metrics
    const totalUsers = await prisma.user.count();
    const newUsers = await prisma.user.count({
      where: { createdAt: { gte: startDate } },
    });
    const suspendedUsers = await prisma.user.count({
      where: { moderationStatus: 'SUSPENDED' },
    });
    const bannedUsers = await prisma.user.count({
      where: { moderationStatus: 'BANNED' },
    });

    // Active users estimation
    const activeUsers = await prisma.session.count({
      where: { expires: { gt: now } },
    });

    // Content Metrics
    const totalPosts = await prisma.post.count();
    const totalVideos = await prisma.video.count();
    const totalComments = await prisma.comment.count();
    const totalVideoComments = await prisma.videoComment.count();

    const recentPosts = await prisma.post.count({ where: { createdAt: { gte: startDate } } });
    const recentVideos = await prisma.video.count({ where: { createdAt: { gte: startDate } } });
    const recentContentVolume = recentPosts + recentVideos;

    const removedPosts = await prisma.post.count({ where: { moderationStatus: 'REMOVED_BY_ADMIN' } });
    const removedVideos = await prisma.video.count({ where: { moderationStatus: 'REMOVED_BY_ADMIN' } });
    const removedContent = removedPosts + removedVideos;

    const restoredContent = await prisma.auditLog.count({
      where: { action: 'RESTORE_CONTENT', createdAt: { gte: startDate } },
    });

    // Moderation & Reports
    const openReports = await prisma.report.count({
      where: { status: { in: ['PENDING', 'UNDER_REVIEW'] } },
    });

    const overdueThreshold = new Date(now.getTime() - 24 * 60 * 60 * 1000); // 24h SLA
    const overdueReports = await prisma.report.count({
      where: {
        status: { in: ['PENDING', 'UNDER_REVIEW'] },
        createdAt: { lt: overdueThreshold },
      },
    });

    const reportsByCategoryRaw = await prisma.report.groupBy({
      by: ['reason'],
      _count: { id: true },
    });
    const reportsByCategory = reportsByCategoryRaw.reduce(
      (acc, curr) => {
        acc[curr.reason] = curr._count.id;
        return acc;
      },
      {} as Record<string, number>,
    );

    const moderationEffectiveness = await getModerationEffectivenessMetrics(startDate, now);
    const eventPipelineHealth = await getEventPipelineHealth(now);
    const lateArrivingEvents = await getLateArrivingEventsMetric(now);
    const eventAcceptanceRate = await getEventAcceptanceRate(now);
    const requiredFieldCompleteness = await getRequiredFieldCompleteness(now);
    const duplicateEventRate = await getDuplicateEventRate(now);
    const pageLoadTime = await getPageLoadTimeMetric();
    const dashboardFreshness = await getDashboardFreshness(now);
    const schemaDrift = await getSchemaDriftMetric(now);

    // Video Operations
    const processingBacklog = await prisma.video.count({
      where: { status: { in: ['UPLOADING', 'PROCESSING'] } },
    });
    const failedJobs = await prisma.videoTranscode.count({
      where: { status: 'FAILED' },
    });
    const recentUploadFailures = await prisma.video.count({
      where: { status: 'FAILED', createdAt: { gte: startDate } },
    });

    // Storage estimation
    const transcodes = await prisma.videoTranscode.aggregate({
      _sum: { sizeBytes: true },
    });
    const storageConsumptionBytes = transcodes._sum.sizeBytes || 0;

    return NextResponse.json({
      period,
      eventPipelineHealth,
      lateArrivingEvents,
      eventAcceptanceRate,
      requiredFieldCompleteness,
      duplicateEventRate,
      pageLoadTime,
      dashboardFreshness,
      schemaDrift,
      users: {
        totalUsers,
        newUsers,
        activeUsers,
        suspendedUsers,
        bannedUsers,
      },
      content: {
        totalPosts,
        totalVideos,
        totalComments: totalComments + totalVideoComments,
        recentContentVolume,
        removedContent,
        restoredContent,
      },
      moderation: {
        openReports,
        overdueReports,
        reportsByCategory,
        moderationActionsTaken: moderationEffectiveness.enforcementActions,
        effectiveness: moderationEffectiveness,
      },
      mediaOperations: {
        processingBacklog,
        failedJobs,
        recentUploadFailures,
        storageConsumptionBytes,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch dashboard metrics', details: error.message }, { status: 500 });
  }
}
