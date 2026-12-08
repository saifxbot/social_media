import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { rejectAdReview } from '@/lib/ads/adReviewActions';

export const dynamic = 'force-dynamic';

/** POST /api/admin/ads/reviews/[id]/reject */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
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
  const { id } = await params;

  try {
    const body = await request.json().catch(() => ({}));
    const reason = typeof body.reason === 'string' ? body.reason : null;

    const result = await rejectAdReview(id, adminUserId, reason);
    if (!result.ok) {
      return createErrorResponse(result.code, result.message, result.httpStatus, requestId);
    }

    const review = await prisma.adReviewRequest.findUnique({ where: { id } });
    await createAuditLog({
      adminUserId,
      adminEmail,
      action: result.orphaned ? 'ad_review.orphaned_cleared' : 'ad_review.rejected',
      targetType: 'ad_review',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      reason,
      newValue: {
        campaignId: review?.campaignId,
        entityType: review?.entityType,
        orphaned: Boolean(result.orphaned),
      },
    });

    return createSuccessResponse({
      success: true,
      orphaned: Boolean(result.orphaned),
      message: result.orphaned ? 'Campaign was deleted — review cleared from queue.' : undefined,
    });
  } catch (error) {
    console.error('[POST /api/admin/ads/reviews/[id]/reject]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to reject', 500, requestId);
  }
}
