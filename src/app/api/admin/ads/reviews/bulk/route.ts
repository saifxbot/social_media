import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { approveAdReview, clearPendingAdReviews, rejectAdReview } from '@/lib/ads/adReviewActions';

export const dynamic = 'force-dynamic';

/**
 * POST /api/admin/ads/reviews/bulk
 * Body: { action: 'approve' | 'reject' | 'clear', reason?: string }
 */
export async function POST(request: NextRequest) {
  const authResult = await requireAuth(request, 'content.view');
  if (!authResult.success) {
    return createErrorResponse(
      authResult.error!.code,
      authResult.error!.message,
      authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401,
      authResult.context?.requestId,
    );
  }

  const { adminUserId, adminEmail, requestId, ipAddress, sessionId } = authResult.context!;

  try {
    const body = await request.json().catch(() => ({}));
    const action = body.action as string;
    const reason = typeof body.reason === 'string' ? body.reason : null;

    if (action !== 'approve' && action !== 'reject' && action !== 'clear') {
      return createErrorResponse(
        'INVALID_REQUEST',
        'action must be approve, reject, or clear',
        400,
        requestId,
      );
    }

    if (action === 'clear') {
      const cleared = await clearPendingAdReviews(adminUserId, reason);
      await createAuditLog({
        adminUserId,
        adminEmail,
        action: 'ad_review.bulk_cleared',
        targetType: 'ad_review',
        targetId: 'bulk',
        requestId,
        ipAddress,
        sessionId,
        outcome: 'success',
        reason,
        newValue: { cleared },
      });
      return createSuccessResponse({ success: true, action, processed: cleared, failed: 0 });
    }

    const pending = await prisma.adReviewRequest.findMany({
      where: { status: 'PENDING' },
      orderBy: { submittedAt: 'asc' },
      select: { id: true },
    });

    let processed = 0;
    let failed = 0;
    for (const item of pending) {
      const result =
        action === 'approve'
          ? await approveAdReview(item.id, adminUserId)
          : await rejectAdReview(item.id, adminUserId, reason);
      if (result.ok) processed += 1;
      else failed += 1;
    }

    await createAuditLog({
      adminUserId,
      adminEmail,
      action: action === 'approve' ? 'ad_review.bulk_approved' : 'ad_review.bulk_rejected',
      targetType: 'ad_review',
      targetId: 'bulk',
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      reason,
      newValue: { processed, failed },
    });

    return createSuccessResponse({ success: true, action, processed, failed });
  } catch (error) {
    console.error('[POST /api/admin/ads/reviews/bulk]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Bulk action failed', 500, requestId);
  }
}
