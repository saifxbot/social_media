import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';

export const dynamic = 'force-dynamic';

/**
 * GET /api/admin/ads/reviews/[id]
 * Full review detail + nested campaign (ad sets, ads, creatives) for the admin panel.
 */
export async function GET(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const authResult = await requireAuth(request, 'content.view');
  if (!authResult.success) {
    return createErrorResponse(
      authResult.error!.code,
      authResult.error!.message,
      authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401,
      authResult.context?.requestId,
    );
  }

  const { id } = await params;
  const review = await prisma.adReviewRequest.findUnique({ where: { id } });
  if (!review) {
    return createErrorResponse('NOT_FOUND', 'Review not found', 404, authResult.context?.requestId);
  }

  const campaignRow = await prisma.adCampaign.findUnique({
    where: { id: review.campaignId },
    select: {
      ...selectAdCampaign,
      advertiser: { select: { id: true, name: true, email: true, username: true } },
    },
  });

  const campaign = campaignRow
    ? (() => {
        const { advertiser, ...campaignFields } = campaignRow;
        return {
          ...toGetAdCampaign(campaignFields, undefined),
          advertiser,
        };
      })()
    : null;

  return createSuccessResponse({
    review: {
      ...review,
      campaignMissing: !campaignRow,
      campaign,
    },
  });
}
