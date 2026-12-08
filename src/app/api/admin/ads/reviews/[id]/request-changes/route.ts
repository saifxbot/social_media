import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { requestChangesAdReview } from '@/lib/ads/adReviewActions';

export const dynamic = 'force-dynamic';

/** POST /api/admin/ads/reviews/[id]/request-changes */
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
    const body = z.object({ reason: z.string().min(3).max(1000) }).parse(await request.json());
    const result = await requestChangesAdReview(id, adminUserId, body.reason);
    if (!result.ok) {
      return createErrorResponse(result.code, result.message, result.httpStatus, requestId);
    }

    const review = await prisma.adReviewRequest.findUnique({ where: { id } });
    await createAuditLog({
      adminUserId,
      adminEmail,
      action: 'ad_review.changes_requested',
      targetType: 'ad_review',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { reason: body.reason, campaignId: review?.campaignId },
    });

    return createSuccessResponse({ success: true });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return createErrorResponse('VALIDATION', error.issues[0]?.message ?? 'Invalid body', 422, requestId);
    }
    console.error('[POST /api/admin/ads/reviews/[id]/request-changes]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed', 500, requestId);
  }
}
