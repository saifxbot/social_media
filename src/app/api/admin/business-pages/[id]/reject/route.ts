import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/sendEmail';
import { notifyBusinessPageOwner } from '@/lib/notifications/businessPageNotification';

export const dynamic = 'force-dynamic';

// POST /api/admin/business-pages/[id]/reject
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
  const params = await props.params;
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
    const { id } = await params;

    const { reason } = await request.json().catch(() => ({ reason: '' }));
    const rejectionReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : 'Did not meet community guidelines';

    const page = await prisma.businessPage.findUnique({
      where: { id },
      include: { owner: { select: { email: true } } },
    });
    if (!page) return createErrorResponse('NOT_FOUND', 'Page not found', 404, requestId);
    if (page.status !== 'PENDING') {
      return createErrorResponse('INVALID_STATE', 'Page is no longer pending', 400, requestId);
    }

    const updated = await prisma.businessPage.update({
      where: { id },
      data: {
        status: 'REJECTED',
        rejectionReason,
      },
    });

    await createAuditLog({
      adminUserId,
      adminEmail,
      action: 'business_page.rejected',
      targetType: 'business_page',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { pageName: page.name, ownerId: page.ownerId, rejectionReason },
    });

    if (page.owner.email) {
      try {
        await sendEmail({
          to: page.owner.email,
          subject: 'Update on Your Amanah Business Page',
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 15px;">
              <h2 style="color: #EF4444; margin-top: 0;">Page Not Approved</h2>
              <p>Your business page <strong>${page.name}</strong> was not approved at this time.</p>
              <p><strong>Reason:</strong> ${rejectionReason}</p>
              <p>You can update your page details and contact support if you believe this was a mistake.</p>
              <hr style="border: 0; border-top: 1px solid #e2e8f0; margin: 20px 0;" />
              <p style="font-size: 12px; color: #64748b;">Best regards,<br/>The Amanah Team</p>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error('Failed to send business page rejection email:', emailErr);
      }
    }

    try {
      await notifyBusinessPageOwner({
        ownerId: page.ownerId,
        pageId: page.id,
        pageName: page.name,
        type: 'BUSINESS_PAGE_REJECTED',
        reason: rejectionReason,
      });
    } catch (notifyErr) {
      console.error('Failed to create business page rejection notification:', notifyErr);
    }

    return createSuccessResponse({ success: true, page: { id: updated.id, status: updated.status } });
  } catch (error) {
    console.error('[POST /api/admin/business-pages/[id]/reject]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to reject page', 500, requestId);
  }
}
