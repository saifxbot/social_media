import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';

export const dynamic = 'force-dynamic';

/** GET /api/admin/ads/reviews?status=PENDING */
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
    const statusParam = (request.nextUrl.searchParams.get('status') ?? 'PENDING').toUpperCase();
    const entityType = request.nextUrl.searchParams.get('entityType');
    const take = Math.min(200, Math.max(1, Number(request.nextUrl.searchParams.get('limit') || 100)));

    const statusFilter =
      statusParam === 'HISTORY'
        ? { status: { in: ['APPROVED', 'REJECTED'] as const } }
        : statusParam === 'APPROVED' || statusParam === 'REJECTED' || statusParam === 'PENDING'
          ? { status: statusParam as 'PENDING' | 'APPROVED' | 'REJECTED' }
          : { status: 'PENDING' as const };

    const reviews = await prisma.adReviewRequest.findMany({
      where: {
        ...statusFilter,
        ...(entityType === 'CAMPAIGN' || entityType === 'AD_SET' || entityType === 'AD'
          ? { entityType }
          : {}),
      },
      orderBy:
        statusParam === 'PENDING'
          ? { submittedAt: 'desc' }
          : [{ reviewedAt: 'desc' }, { submittedAt: 'desc' }],
      take,
    });

    const campaignIds = [...new Set(reviews.map((r) => r.campaignId))];
    const campaigns = await prisma.adCampaign.findMany({
      where: { id: { in: campaignIds } },
      select: {
        id: true,
        name: true,
        objective: true,
        status: true,
        advertiser: { select: { id: true, name: true, email: true } },
        adSets: {
          select: {
            id: true,
            name: true,
            status: true,
            ads: { select: { id: true, name: true, status: true } },
          },
        },
      },
    });
    const campaignMap = new Map(campaigns.map((c) => [c.id, c]));

    const counts = await prisma.adReviewRequest.groupBy({
      by: ['status'],
      _count: { _all: true },
    });
    const countMap = Object.fromEntries(counts.map((c) => [c.status, c._count._all])) as Record<
      string,
      number
    >;

    return createSuccessResponse({
      counts: {
        pending: countMap.PENDING ?? 0,
        approved: countMap.APPROVED ?? 0,
        rejected: countMap.REJECTED ?? 0,
        history: (countMap.APPROVED ?? 0) + (countMap.REJECTED ?? 0),
      },
      reviews: reviews.map((r) => {
        const campaign = campaignMap.get(r.campaignId) ?? null;
        const adSetCount = campaign?.adSets.length ?? 0;
        const adCount = campaign?.adSets.reduce((n, s) => n + s.ads.length, 0) ?? 0;
        return {
          ...r,
          campaign: campaign
            ? {
                id: campaign.id,
                name: campaign.name,
                objective: campaign.objective,
                status: campaign.status,
                advertiser: campaign.advertiser,
                adSetCount,
                adCount,
                adSets: campaign.adSets,
              }
            : null,
        };
      }),
    });
  } catch (error) {
    console.error('[GET /api/admin/ads/reviews]', error);
    return createErrorResponse(
      'INTERNAL_ERROR',
      error instanceof Error ? error.message : 'Failed to load ad reviews',
      500,
      authResult.context?.requestId,
    );
  }
}
