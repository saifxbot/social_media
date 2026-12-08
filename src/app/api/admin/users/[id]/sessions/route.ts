import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';

export async function DELETE(req: NextRequest, { params }: { params: { id: string } }) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.revoke_sessions');
  if (errorResponse) return errorResponse;

  try {
    const userId = params.id;
    const body = await req.json().catch(() => ({}));
    const reason = body.reason || 'Revoked user sessions via admin console';

    const count = await prisma.session.deleteMany({
      where: { userId },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: 'REVOKE_USER_SESSIONS',
      targetType: 'USER',
      targetId: userId,
      reason,
      note: `Revoked ${count.count} active sessions`,
      ipAddress,
      userAgent,
    });

    return NextResponse.json({
      success: true,
      revokedCount: count.count,
      message: `Successfully revoked ${count.count} active sessions for user ${userId}`,
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to revoke user sessions', details: error.message }, { status: 500 });
  }
}
