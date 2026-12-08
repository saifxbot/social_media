import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/sendEmail';
import { notifyBusinessPageOwner } from '@/lib/notifications/businessPageNotification';

export const dynamic = 'force-dynamic';

// POST /api/admin/business-pages/[id]/block — hide an approved page from the public
export async function POST(request: NextRequest, props: { params: Promise<{ id: string }> }) {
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
    const { reason } = await request.json().catch(() => ({ reason: '' }));
    const blockReason =
      typeof reason === 'string' && reason.trim()
        ? reason.trim()
        : 'This page was blocked for violating community guidelines';

    const page = await prisma.businessPage.findUnique({
      where: { id },
      include: { owner: { select: { email: true } } },
    });
    if (!page) return createErrorResponse('NOT_FOUND', 'Page not found', 404, requestId);
    if (page.status !== 'APPROVED') {
      return createErrorResponse('INVALID_STATE', 'Only approved pages can be blocked', 400, requestId);
    }

    const updated = await prisma.businessPage.update({
      where: { id },
      data: {
        status: 'BLOCKED',
        rejectionReason: blockReason,
      },
    });

    await createAuditLog({
      adminUserId,
      adminEmail,
      action: 'business_page.blocked',
      targetType: 'business_page',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { pageName: page.name, ownerId: page.ownerId, blockReason },
    });

    if (page.owner.email) {
      try {
        await sendEmail({
          to: page.owner.email,
          subject: 'Your Amanah Business Page Has Been Blocked',
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 15px;">
              <h2 style="color: #EF4444; margin-top: 0;">Page blocked</h2>
              <p>Your business page <strong>${page.name}</strong> has been blocked and is no longer visible to the public.</p>
              <p><strong>Reason:</strong> ${blockReason}</p>
              <p>Contact support if you believe this was a mistake.</p>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error('Failed to send business page block email:', emailErr);
      }
    }

    try {
      await notifyBusinessPageOwner({
        ownerId: page.ownerId,
        pageId: page.id,
        pageName: page.name,
        type: 'BUSINESS_PAGE_BLOCKED',
        reason: blockReason,
      });
    } catch (notifyErr) {
      console.error('Failed to create business page block notification:', notifyErr);
    }

    return createSuccessResponse({ success: true, page: { id: updated.id, status: updated.status } });
  } catch (error) {
    console.error('[POST /api/admin/business-pages/[id]/block]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to block page', 500, requestId);
  }
}
