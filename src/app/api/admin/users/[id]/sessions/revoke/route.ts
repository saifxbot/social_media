import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { logAuditEvent } from '@/lib/audit';
import { setSessionsRevokedAt } from '@/lib/moderation/sanctionCache';

export async function POST(req: NextRequest, { params }: { params: { id: string } }) {
  try {
    const { auth, errorResponse } = await requireAdminPermission(req, 'users.revoke_sessions');
    if (errorResponse) return errorResponse;

    const adminId = auth!.admin.id;
    const { id } = params;

    const body = await req.json().catch(() => ({}));
    const { sessionId, reason = 'Administrative session revocation' } = body;

    const user = await prisma.user.findUnique({
      where: { id },
      select: { id: true, username: true },
    });

    if (!user) {
      return NextResponse.json({ error: 'User not found' }, { status: 404 });
    }

    let deletedCount = 0;

    if (sessionId) {
      const deleted = await prisma.session.deleteMany({
        where: { id: sessionId, userId: id },
      });
      deletedCount = deleted.count;
    } else {
      const deleted = await prisma.session.deleteMany({
        where: { userId: id },
      });
      deletedCount = deleted.count;
    }

    // Sign the user out now (checklist item 7). Sessions are JWTs with no per-session id,
    // so even a single-session revoke has to sign out every login made before now.
    await setSessionsRevokedAt(id);

    await logAuditEvent({
      adminId,
      action: 'USER_SESSIONS_REVOKE',
      targetType: 'USER',
      targetId: id,
      reason,
      note: sessionId ? `Revoked session ${sessionId}` : `Revoked all ${deletedCount} active sessions`,
      ipAddress: req.headers.get('x-forwarded-for') || '127.0.0.1',
      userAgent: req.headers.get('user-agent') || 'admin-client',
      requestId: req.headers.get('x-request-id') || undefined,
      outcome: 'SUCCESS',
    });

    return NextResponse.json({
      success: true,
      message: `Successfully revoked ${deletedCount} session(s) for user ${user.username || id}`,
      revokedCount: deletedCount,
    });
  } catch (error: any) {
    console.error('Error revoking user sessions:', error);
    return NextResponse.json({ error: 'An unexpected error occurred while revoking sessions' }, { status: 500 });
  }
}
