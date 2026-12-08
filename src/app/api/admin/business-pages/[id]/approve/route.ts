import { NextRequest } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { sendEmail } from '@/lib/sendEmail';
import { notifyBusinessPageOwner } from '@/lib/notifications/businessPageNotification';

export const dynamic = 'force-dynamic';

const REINSTATABLE = new Set(['PENDING', 'REJECTED', 'BLOCKED']);

// POST /api/admin/business-pages/[id]/approve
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

    const page = await prisma.businessPage.findUnique({
      where: { id },
      include: { owner: { select: { email: true } } },
    });
    if (!page) return createErrorResponse('NOT_FOUND', 'Page not found', 404, requestId);
    if (!REINSTATABLE.has(page.status)) {
      return createErrorResponse('INVALID_STATE', 'Page cannot be approved in its current state', 400, requestId);
    }

    const wasBlocked = page.status === 'BLOCKED';
    const updated = await prisma.businessPage.update({
      where: { id },
      data: {
        status: 'APPROVED',
        rejectionReason: null,
      },
    });

    await createAuditLog({
      adminUserId,
      adminEmail,
      action: wasBlocked ? 'business_page.restored' : 'business_page.approved',
      targetType: 'business_page',
      targetId: id,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { pageName: page.name, ownerId: page.ownerId, previousStatus: page.status },
    });

    if (page.owner.email) {
      try {
        await sendEmail({
          to: page.owner.email,
          subject: wasBlocked
            ? 'Your Amanah Business Page Has Been Restored'
            : 'Your Amanah Business Page Has Been Approved!',
          html: `
            <div style="font-family: Arial, sans-serif; padding: 20px; color: #333; max-width: 600px; margin: 0 auto; border: 1px solid #e2e8f0; border-radius: 15px;">
              <h2 style="color: #10B981; margin-top: 0;">${wasBlocked ? 'Page restored' : 'Congratulations!'}</h2>
              <p>Your business page <strong>${page.name}</strong> is now live on Amanah.</p>
              <div style="margin: 20px 0;">
                <a href="${process.env.URL || 'http://localhost:3000'}/pages/${page.id}" style="background-color: #10B981; color: white; padding: 10px 20px; text-decoration: none; border-radius: 15px; font-weight: bold; display: inline-block;">View Page</a>
              </div>
            </div>
          `,
        });
      } catch (emailErr) {
        console.error('Failed to send business page approval email:', emailErr);
      }
    }

    try {
      await notifyBusinessPageOwner({
        ownerId: page.ownerId,
        pageId: page.id,
        pageName: page.name,
        type: 'BUSINESS_PAGE_APPROVED',
        restored: wasBlocked,
      });
    } catch (notifyErr) {
      console.error('Failed to create business page approval notification:', notifyErr);
    }

    return createSuccessResponse({ success: true, page: { id: updated.id, status: updated.status } });
  } catch (error) {
    console.error('[POST /api/admin/business-pages/[id]/approve]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed to approve page', 500, requestId);
  }
}
