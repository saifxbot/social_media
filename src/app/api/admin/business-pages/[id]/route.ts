import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';

export const dynamic = 'force-dynamic';

// DELETE /api/admin/business-pages/[id] — permanently remove a business page
export async function DELETE(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
  const authResult = await requireAuth(request, 'content.remove');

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
    const { id } = await params;

    const page = await prisma.businessPage.findUnique({ where: { id } });
    if (!page) return createErrorResponse('NOT_FOUND', 'Page not found', 404, requestId);

    await prisma.businessPage.delete({ where: { id } });

    await createAuditLog({
      adminUserId,
      adminEmail,
      action: 'business_page.removed',
      targetType: 'business_page',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { pageName: page.name, ownerId: page.ownerId, previousStatus: page.status },
    });

    return createSuccessResponse({ success: true });
  } catch (error) {
    console.error('[DELETE /api/admin/business-pages/[id]]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to remove page', 500, requestId);
  }
}
