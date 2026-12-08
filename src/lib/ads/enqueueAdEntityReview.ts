import prisma from '@/lib/prisma/prisma';
import { AdReviewEntityType } from '@prisma/client';

/**
 * Creates a PENDING review item for admin. Supersedes any open review for the same entity.
 */
export async function enqueueAdEntityReview(params: {
  entityType: AdReviewEntityType;
  entityId: string;
  campaignId: number;
  advertiserId: string;
  summary: string;
}) {
  const { entityType, entityId, campaignId, advertiserId, summary } = params;

  await prisma.adReviewRequest.updateMany({
    where: { entityType, entityId, status: 'PENDING' },
    data: {
      status: 'REJECTED',
      reason: 'Superseded by a newer submission',
      reviewedAt: new Date(),
      reviewedBy: 'system:review',
    },
  });

  return prisma.adReviewRequest.create({
    data: {
      entityType,
      entityId,
      campaignId,
      advertiserId,
      summary,
      status: 'PENDING',
    },
  });
}

/** True when this campaign still has an open first-time package review. */
export async function hasPendingCampaignReview(campaignId: number): Promise<boolean> {
  const pending = await prisma.adReviewRequest.findFirst({
    where: {
      entityType: 'CAMPAIGN',
      entityId: String(campaignId),
      status: 'PENDING',
    },
    select: { id: true },
  });
  return Boolean(pending);
}
