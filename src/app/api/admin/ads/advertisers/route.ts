import { NextRequest } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { requireAuth, createErrorResponse, createSuccessResponse } from '@/lib/middleware';
import { createAuditLog } from '@/lib/audit';
import { creditAdvertiserWallet } from '@/lib/ads/billing';
import { notifyAdvertiserAccountOwner } from '@/lib/notifications/advertiserAccountNotification';

export const dynamic = 'force-dynamic';

/** GET /api/admin/ads/advertisers?status= */
export async function GET(request: NextRequest) {
  const authResult = await requireAuth(request, 'content.view');
  if (!authResult.success) {
    return createErrorResponse(
      authResult.error!.code,
      authResult.error!.message,
      authResult.error!.code === 'PERMISSION_DENIED' ? 403 : 401,
      authResult.context?.requestId,
    );
  }

  try {
    const status = request.nextUrl.searchParams.get('status');
    const where =
      status && ['DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED'].includes(status)
        ? { status: status as 'PENDING_REVIEW' }
        : {};

    const [accounts, pending, approved, rejected, suspended] = await Promise.all([
      prisma.advertiserAccount.findMany({
        where,
        orderBy: { updatedAt: 'desc' },
        take: 100,
        include: {
          owner: { select: { id: true, name: true, email: true, username: true } },
          verifications: { orderBy: { submittedAt: 'desc' }, take: 3 },
        },
      }),
      prisma.advertiserAccount.count({ where: { status: 'PENDING_REVIEW' } }),
      prisma.advertiserAccount.count({ where: { status: 'APPROVED' } }),
      prisma.advertiserAccount.count({ where: { status: 'REJECTED' } }),
      prisma.advertiserAccount.count({ where: { status: 'SUSPENDED' } }),
    ]);

    return createSuccessResponse({
      accounts,
      counts: { pending, approved, rejected, suspended },
    });
  } catch (error) {
    console.error('[GET /api/admin/ads/advertisers]', error);
    return createErrorResponse(
      'INTERNAL_ERROR',
      error instanceof Error ? error.message : 'Failed to load advertisers',
      500,
      authResult.context?.requestId,
    );
  }
}

const actionSchema = z.object({
  accountId: z.string().min(1),
  action: z.enum(['approve', 'reject', 'suspend', 'credit']),
  reason: z.string().max(1000).optional().nullable(),
  amount: z.number().positive().optional(),
  note: z.string().max(500).optional(),
});

/** POST /api/admin/ads/advertisers — approve / reject / suspend / credit wallet */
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
    const body = actionSchema.parse(await request.json());
    const account = await prisma.advertiserAccount.findUnique({ where: { id: body.accountId } });
    if (!account) return createErrorResponse('NOT_FOUND', 'Not found', 404, requestId);

    if (body.action === 'credit') {
      if (!body.amount) return createErrorResponse('INVALID', 'amount required', 400, requestId);
      const result = await creditAdvertiserWallet({
        accountId: body.accountId,
        amount: body.amount,
        adminUserId,
        note: body.note,
      });
      await createAuditLog({
        adminUserId,
        adminEmail,
        action: 'ads.advertiser.credit',
        targetType: 'advertiser_account',
        targetId: body.accountId,
        requestId,
        ipAddress,
        sessionId,
        outcome: 'success',
        newValue: { amount: body.amount, note: body.note },
      });
      try {
        await notifyAdvertiserAccountOwner({
          ownerId: account.ownerUserId,
          businessName: result.account.businessName,
          type: 'ADVERTISER_WALLET_CREDITED',
          amount: body.amount,
          currency: result.account.currency,
        });
      } catch (err) {
        console.error('Failed to notify advertiser of wallet credit:', err);
      }
      return createSuccessResponse({ account: result.account, invoice: result.invoice });
    }

    if (body.action === 'approve') {
      const updated = await prisma.advertiserAccount.update({
        where: { id: body.accountId },
        data: {
          status: 'APPROVED',
          approvedAt: new Date(),
          approvedBy: adminUserId,
          rejectionReason: null,
        },
      });
      await prisma.advertiserVerification.updateMany({
        where: { accountId: body.accountId, status: 'PENDING' },
        data: { status: 'APPROVED', reviewedAt: new Date(), reviewedBy: adminUserId },
      });
      await createAuditLog({
        adminUserId,
        adminEmail,
        action: 'ads.advertiser.approved',
        targetType: 'advertiser_account',
        targetId: body.accountId,
        requestId,
        ipAddress,
        sessionId,
        outcome: 'success',
      });
      try {
        await notifyAdvertiserAccountOwner({
          ownerId: updated.ownerUserId,
          businessName: updated.businessName,
          type: 'ADVERTISER_ACCOUNT_APPROVED',
        });
      } catch (err) {
        console.error('Failed to notify advertiser of approval:', err);
      }
      return createSuccessResponse({ account: updated });
    }

    if (body.action === 'reject') {
      const updated = await prisma.advertiserAccount.update({
        where: { id: body.accountId },
        data: {
          status: 'REJECTED',
          rejectionReason: body.reason || 'Rejected by admin',
          approvedAt: null,
          approvedBy: null,
        },
      });
      await prisma.advertiserVerification.updateMany({
        where: { accountId: body.accountId, status: 'PENDING' },
        data: { status: 'REJECTED', reviewedAt: new Date(), reviewedBy: adminUserId },
      });
      await createAuditLog({
        adminUserId,
        adminEmail,
        action: 'ads.advertiser.rejected',
        targetType: 'advertiser_account',
        targetId: body.accountId,
        requestId,
        ipAddress,
        sessionId,
        outcome: 'success',
        newValue: { reason: body.reason },
      });
      try {
        await notifyAdvertiserAccountOwner({
          ownerId: updated.ownerUserId,
          businessName: updated.businessName,
          type: 'ADVERTISER_ACCOUNT_REJECTED',
          reason: body.reason || 'Rejected by admin',
        });
      } catch (err) {
        console.error('Failed to notify advertiser of rejection:', err);
      }
      return createSuccessResponse({ account: updated });
    }

    const updated = await prisma.advertiserAccount.update({
      where: { id: body.accountId },
      data: {
        status: 'SUSPENDED',
        rejectionReason: body.reason || 'Suspended by admin',
      },
    });
    await createAuditLog({
      adminUserId,
      adminEmail,
      action: 'ads.advertiser.suspended',
      targetType: 'advertiser_account',
      targetId: body.accountId,
      requestId,
      ipAddress,
      sessionId,
      outcome: 'success',
      newValue: { reason: body.reason },
    });
    try {
      await notifyAdvertiserAccountOwner({
        ownerId: updated.ownerUserId,
        businessName: updated.businessName,
        type: 'ADVERTISER_ACCOUNT_SUSPENDED',
        reason: body.reason || 'Suspended by admin',
      });
    } catch (err) {
      console.error('Failed to notify advertiser of suspension:', err);
    }
    return createSuccessResponse({ account: updated });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return createErrorResponse('VALIDATION', error.issues[0]?.message ?? 'Invalid body', 422, requestId);
    }
    console.error('[POST /api/admin/ads/advertisers]', error);
    return createErrorResponse('INTERNAL_ERROR', 'Failed', 500, requestId);
  }
}
