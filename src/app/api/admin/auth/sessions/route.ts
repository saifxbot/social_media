import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'admins.manage');
  if (errorResponse) return errorResponse;

  try {
    const sessions = await prisma.adminSession.findMany({
      where: {
        isRevoked: false,
        expiresAt: { gt: new Date() },
      },
      include: {
        admin: {
          select: {
            id: true,
            username: true,
            email: true,
            name: true,
            adminRole: true,
          },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ sessions });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch sessions', details: error.message }, { status: 500 });
  }
}

export async function DELETE(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'admins.manage');
  if (errorResponse) return errorResponse;

  try {
    const { sessionId, adminId } = await req.json();

    if (sessionId) {
      const targetSession = await prisma.adminSession.findUnique({ where: { id: sessionId } });
      if (!targetSession) {
        return NextResponse.json({ error: 'Session not found' }, { status: 404 });
      }

      await prisma.adminSession.update({
        where: { id: sessionId },
        data: { isRevoked: true },
      });

      await createAuditEntry({
        adminId: auth!.admin.id,
        action: 'ADMIN_SESSION_REVOKED',
        targetType: 'ADMIN_SESSION',
        targetId: sessionId,
        reason: 'Revoked administrative session',
      });

      return NextResponse.json({ success: true, message: 'Session revoked successfully' });
    }

    if (adminId) {
      await prisma.adminSession.updateMany({
        where: { adminId, isRevoked: false },
        data: { isRevoked: true },
      });

      await createAuditEntry({
        adminId: auth!.admin.id,
        action: 'ALL_ADMIN_SESSIONS_REVOKED',
        targetType: 'ADMIN',
        targetId: adminId,
        reason: 'Revoked all active sessions for administrator',
      });

      return NextResponse.json({ success: true, message: 'All active sessions revoked for administrator' });
    }

    return NextResponse.json({ error: 'sessionId or adminId required' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to revoke session', details: error.message }, { status: 500 });
  }
}
