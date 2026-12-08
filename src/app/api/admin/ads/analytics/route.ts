import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/ads/analytics
 * Cross-advertiser platform health for ads.
 */
export async function GET(request: NextRequest) {
  const authResult = await requireAuth(request, 'content.view');
  if (!authResult.success) {
    return createErrorResponse(
      authResult.error!.code,
      authResult.error!.message,
      authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401,
      authResult.context?.requestId,
    );
  }

  try {
    const since = new Date();
    since.setDate(since.getDate() - 14);

    const [
      campaignCounts,
      spendAgg,
      impressionCount,
      clickCount,
      conversionCount,
      likeCount,
      reviewCounts,
      topCampaigns,
      recentFraudSignals,
    ] = await Promise.all([
      prisma.adCampaign.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.adCampaign.aggregate({ _sum: { spent: true, budget: true, impressions: true, clicks: true, conversions: true } }),
      prisma.adImpression.count({ where: { impressedAt: { gte: since } } }),
      prisma.adImpression.count({ where: { impressedAt: { gte: since }, clicked: true } }),
      prisma.adConversion.count({ where: { createdAt: { gte: since } } }),
      prisma.adImpression.count({ where: { impressedAt: { gte: since }, liked: true } }),
      prisma.adReviewRequest.groupBy({ by: ['status'], _count: { _all: true } }),
      prisma.adCampaign.findMany({
        orderBy: { spent: 'desc' },
        take: 10,
        select: {
          id: true,
          name: true,
          status: true,
          spent: true,
          budget: true,
          impressions: true,
          clicks: true,
          conversions: true,
          advertiser: { select: { name: true, email: true } },
        },
      }),
      // Simple fraud: same IP hash with many clicks in 24h
      prisma.$queryRaw<Array<{ ipHash: string; clicks: bigint }>>`
        SELECT "ipHash", COUNT(*)::bigint AS clicks
        FROM "AdImpression"
        WHERE "impressedAt" > NOW() - INTERVAL '24 hours'
          AND clicked = true
        GROUP BY "ipHash"
        HAVING COUNT(*) > 20
        ORDER BY COUNT(*) DESC
        LIMIT 10
      `,
    ]);

    const statusMap = Object.fromEntries(campaignCounts.map((c) => [c.status, c._count._all]));
    const reviewMap = Object.fromEntries(reviewCounts.map((c) => [c.status, c._count._all]));

    return createSuccessResponse({
      overview: {
        campaignsActive: statusMap.ACTIVE ?? 0,
        campaignsPaused: statusMap.PAUSED ?? 0,
        campaignsPending: statusMap.PENDING_REVIEW ?? 0,
        totalSpend: spendAgg._sum.spent ?? 0,
        totalBudget: spendAgg._sum.budget ?? 0,
        totalImpressions: spendAgg._sum.impressions ?? 0,
        totalClicks: spendAgg._sum.clicks ?? 0,
        totalConversions: spendAgg._sum.conversions ?? 0,
      },
      last14Days: {
        impressions: impressionCount,
        clicks: clickCount,
        likes: likeCount,
        conversions: conversionCount,
        ctr: impressionCount ? Number(((clickCount / impressionCount) * 100).toFixed(2)) : 0,
        cvr: clickCount ? Number(((conversionCount / clickCount) * 100).toFixed(2)) : 0,
      },
      reviews: {
        pending: reviewMap.PENDING ?? 0,
        approved: reviewMap.APPROVED ?? 0,
        rejected: reviewMap.REJECTED ?? 0,
      },
      topCampaigns,
      fraudSignals: recentFraudSignals.map((f) => ({
        ipHashPrefix: f.ipHash.slice(0, 10),
        clicks24h: Number(f.clicks),
      })),
    });
  } catch (error) {
    console.error('[GET /api/admin/ads/analytics]', error);
    return createErrorResponse(
      'INTERNAL_ERROR',
      error instanceof Error ? error.message : 'Failed to load ads analytics',
      500,
      authResult.context?.requestId,
    );
  }
}
