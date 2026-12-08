import prisma from '@/lib/prisma/prisma';
import { notifyAdReviewOwner } from '@/lib/notifications/adReviewNotification';

type ReviewActionResult =
  | { ok: true; orphaned?: boolean }
  | { ok: false; code: string; message: string; httpStatus: number };

async function closeOrphanedReview(reviewId: string, adminUserId: string, reason: string) {
  await prisma.adReviewRequest.update({
    where: { id: reviewId },
    data: {
      status: 'REJECTED',
      reason,
      reviewedAt: new Date(),
      reviewedBy: adminUserId,
    },
  });
}

/**
 * Approves one pending review. Orphaned reviews (deleted campaign) are dismissed from the queue.
 */
export async function approveAdReview(reviewId: string, adminUserId: string): Promise<ReviewActionResult> {
  const review = await prisma.adReviewRequest.findUnique({ where: { id: reviewId } });
  if (!review) return { ok: false, code: 'NOT_FOUND', message: 'Review not found', httpStatus: 404 };
  if (review.status !== 'PENDING') {
    return { ok: false, code: 'INVALID_STATE', message: 'Review is not pending', httpStatus: 400 };
  }

  const campaign = await prisma.adCampaign.findUnique({
    where: { id: review.campaignId },
    select: { name: true, advertiserId: true },
  });

  if (!campaign) {
    await closeOrphanedReview(reviewId, adminUserId, 'Campaign no longer exists');
    return { ok: true, orphaned: true };
  }

  let entityName = campaign.name;
  let notifyType: 'AD_CAMPAIGN_APPROVED' | 'AD_SET_APPROVED' | 'AD_APPROVED' = 'AD_APPROVED';

  if (review.entityType === 'CAMPAIGN') {
    const pendingEntityReviews = await prisma.adReviewRequest.findMany({
      where: {
        campaignId: review.campaignId,
        status: 'PENDING',
        entityType: { in: ['AD_SET', 'AD'] },
        id: { not: reviewId },
      },
      select: { entityType: true, entityId: true },
    });
    const skipAdSetIds = pendingEntityReviews.filter((r) => r.entityType === 'AD_SET').map((r) => r.entityId);
    const skipAdIds = pendingEntityReviews.filter((r) => r.entityType === 'AD').map((r) => r.entityId);

    await prisma.adCampaign.update({
      where: { id: review.campaignId },
      data: { status: 'ACTIVE', updatedAt: new Date() },
    });

    await prisma.adSet.updateMany({
      where: {
        campaignId: review.campaignId,
        status: 'PENDING_REVIEW',
        ...(skipAdSetIds.length ? { id: { notIn: skipAdSetIds } } : {}),
      },
      data: { status: 'ACTIVE' },
    });

    const adSets = await prisma.adSet.findMany({
      where: { campaignId: review.campaignId },
      select: { id: true },
    });
    const adSetIds = adSets.map((s) => s.id);
    if (adSetIds.length) {
      await prisma.ad.updateMany({
        where: {
          adSetId: { in: adSetIds },
          status: 'PENDING_REVIEW',
          ...(skipAdIds.length ? { id: { notIn: skipAdIds } } : {}),
        },
        data: { status: 'ACTIVE' },
      });
    }

    notifyType = 'AD_CAMPAIGN_APPROVED';
  } else if (review.entityType === 'AD_SET') {
    const adSet = await prisma.adSet.update({
      where: { id: review.entityId },
      data: { status: 'ACTIVE' },
      select: { name: true },
    });
    entityName = adSet.name;
    notifyType = 'AD_SET_APPROVED';
  } else {
    const ad = await prisma.ad.update({
      where: { id: review.entityId },
      data: { status: 'ACTIVE' },
      select: { name: true },
    });
    entityName = ad.name;
    notifyType = 'AD_APPROVED';
  }

  await prisma.adReviewRequest.update({
    where: { id: reviewId },
    data: { status: 'APPROVED', reviewedAt: new Date(), reviewedBy: adminUserId },
  });

  try {
    await notifyAdReviewOwner({
      ownerId: campaign.advertiserId,
      entityName,
      campaignName: campaign.name,
      type: notifyType,
    });
  } catch (err) {
    console.error('Failed to notify advertiser of approval:', err);
  }

  return { ok: true };
}

/**
 * Rejects one pending review. Orphaned reviews are dismissed from the queue.
 */
export async function rejectAdReview(
  reviewId: string,
  adminUserId: string,
  reason: string | null,
): Promise<ReviewActionResult> {
  const review = await prisma.adReviewRequest.findUnique({ where: { id: reviewId } });
  if (!review) return { ok: false, code: 'NOT_FOUND', message: 'Review not found', httpStatus: 404 };
  if (review.status !== 'PENDING') {
    return { ok: false, code: 'INVALID_STATE', message: 'Review is not pending', httpStatus: 400 };
  }

  const campaign = await prisma.adCampaign.findUnique({
    where: { id: review.campaignId },
    select: { name: true, advertiserId: true },
  });

  if (!campaign) {
    await closeOrphanedReview(reviewId, adminUserId, reason || 'Campaign no longer exists');
    return { ok: true, orphaned: true };
  }

  let entityName = campaign.name;
  let notifyType: 'AD_CAMPAIGN_REJECTED' | 'AD_SET_REJECTED' | 'AD_REJECTED' = 'AD_REJECTED';

  if (review.entityType === 'CAMPAIGN') {
    const pendingEntityReviews = await prisma.adReviewRequest.findMany({
      where: {
        campaignId: review.campaignId,
        status: 'PENDING',
        entityType: { in: ['AD_SET', 'AD'] },
        id: { not: reviewId },
      },
      select: { entityType: true, entityId: true },
    });
    const skipAdSetIds = pendingEntityReviews.filter((r) => r.entityType === 'AD_SET').map((r) => r.entityId);
    const skipAdIds = pendingEntityReviews.filter((r) => r.entityType === 'AD').map((r) => r.entityId);

    await prisma.adSet.updateMany({
      where: {
        campaignId: review.campaignId,
        status: 'PENDING_REVIEW',
        ...(skipAdSetIds.length ? { id: { notIn: skipAdSetIds } } : {}),
      },
      data: { status: 'REJECTED' },
    });

    const adSets = await prisma.adSet.findMany({
      where: { campaignId: review.campaignId },
      select: { id: true },
    });
    const adSetIds = adSets.map((s) => s.id);
    if (adSetIds.length) {
      await prisma.ad.updateMany({
        where: {
          adSetId: { in: adSetIds },
          status: 'PENDING_REVIEW',
          ...(skipAdIds.length ? { id: { notIn: skipAdIds } } : {}),
        },
        data: { status: 'REJECTED' },
      });
    }

    notifyType = 'AD_CAMPAIGN_REJECTED';
  } else if (review.entityType === 'AD_SET') {
    const adSet = await prisma.adSet.update({
      where: { id: review.entityId },
      data: { status: 'REJECTED' },
      select: { name: true },
    });
    entityName = adSet.name;
    notifyType = 'AD_SET_REJECTED';
  } else {
    const ad = await prisma.ad.update({
      where: { id: review.entityId },
      data: { status: 'REJECTED' },
      select: { name: true },
    });
    entityName = ad.name;
    notifyType = 'AD_REJECTED';
  }

  await prisma.adReviewRequest.update({
    where: { id: reviewId },
    data: { status: 'REJECTED', reason, reviewedAt: new Date(), reviewedBy: adminUserId },
  });

  try {
    await notifyAdReviewOwner({
      ownerId: campaign.advertiserId,
      entityName,
      campaignName: campaign.name,
      type: notifyType,
      reason,
    });
  } catch (err) {
    console.error('Failed to notify advertiser of rejection:', err);
  }

  return { ok: true };
}

/**
 * Removes pending reviews from the queue without changing entity delivery status.
 * Useful for sweeping stale/orphaned items.
 */
export async function clearPendingAdReviews(adminUserId: string, reason?: string | null) {
  const result = await prisma.adReviewRequest.updateMany({
    where: { status: 'PENDING' },
    data: {
      status: 'REJECTED',
      reason: reason || 'Cleared from queue by admin',
      reviewedAt: new Date(),
      reviewedBy: adminUserId,
    },
  });
  return result.count;
}

/**
 * Ask advertiser for changes — keeps entities in PENDING_REVIEW / DRAFT-like state.
 */
export async function requestChangesAdReview(
  reviewId: string,
  adminUserId: string,
  reason: string,
): Promise<ReviewActionResult> {
  if (!reason.trim()) {
    return { ok: false, code: 'INVALID', message: 'A reason is required for change requests.', httpStatus: 400 };
  }

  const review = await prisma.adReviewRequest.findUnique({ where: { id: reviewId } });
  if (!review) return { ok: false, code: 'NOT_FOUND', message: 'Review not found', httpStatus: 404 };
  if (review.status !== 'PENDING') {
    return { ok: false, code: 'INVALID_STATE', message: 'Review is not pending', httpStatus: 400 };
  }

  const campaign = await prisma.adCampaign.findUnique({
    where: { id: review.campaignId },
    select: { name: true, advertiserId: true },
  });

  if (!campaign) {
    await closeOrphanedReview(reviewId, adminUserId, reason);
    return { ok: true, orphaned: true };
  }

  await prisma.adReviewRequest.update({
    where: { id: reviewId },
    data: {
      status: 'CHANGES_REQUESTED',
      reason,
      reviewedAt: new Date(),
      reviewedBy: adminUserId,
    },
  });

  // Keep delivery off; leave PENDING_REVIEW entities as-is so advertiser can edit & resubmit.
  try {
    await notifyAdReviewOwner({
      ownerId: campaign.advertiserId,
      entityName: campaign.name,
      campaignName: campaign.name,
      type: 'AD_CAMPAIGN_REJECTED',
      reason: `Changes requested: ${reason}`,
    });
  } catch (err) {
    console.error('Failed to notify advertiser of changes requested:', err);
  }

  return { ok: true };
}
