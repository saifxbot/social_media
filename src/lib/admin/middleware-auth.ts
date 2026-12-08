import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { AdminRole } from '@prisma/client';
import { hasPermission, PermissionAction } from './rbac';
import { createAuditEntry } from './audit';

export interface AdminAuthResult {
  admin: {
    id: string;
    username: string | null;
    email: string | null;
    name: string | null;
    adminRole: AdminRole;
    isMfaEnabled: boolean;
    disabledAt: Date | null;
  };
  session: {
    id: string;
    token: string;
    expiresAt: Date;
  };
}

export async function getAuthenticatedAdmin(req: NextRequest): Promise<AdminAuthResult | null> {
  const authHeader = req.headers.get('authorization');
  let token = authHeader?.startsWith('Bearer ') ? authHeader.substring(7) : null;

  if (!token) {
    token = req.cookies.get('amanah_admin_session')?.value || null;
  }

  if (token) {
    const session = await prisma.adminSession.findUnique({
      where: { token },
      include: {
        admin: {
          select: {
            id: true,
            username: true,
            email: true,
            name: true,
            adminRole: true,
            isMfaEnabled: true,
            disabledAt: true,
          },
        },
      },
    });

    if (session && !session.isRevoked && new Date(session.expiresAt) >= new Date() && !session.admin.disabledAt && session.admin.adminRole) {
      prisma.adminSession.update({
        where: { id: session.id },
        data: { lastActiveAt: new Date() },
      }).catch(() => {});

      return {
        admin: session.admin as AdminAuthResult['admin'],
        session: {
          id: session.id,
          token: session.token,
          expiresAt: session.expiresAt,
        },
      };
    }
  }

  // Local-development shortcut only: any request carrying an x-admin-role / x-admin-id header
  // acts as the first admin account. Off unless explicitly opted into, and never in
  // production — left on, it let anyone call every admin API by adding one header.
  const devHeaderAuth = process.env.NODE_ENV === 'development' && process.env.ADMIN_DEV_AUTH_BYPASS === 'true';
  const adminRoleHeader = req.headers.get('x-admin-role') || req.headers.get('x-admin-id');
  if (devHeaderAuth && adminRoleHeader) {
    const superAdmin = await prisma.user.findFirst({
      where: { adminRole: { not: null } },
    });
    if (superAdmin && superAdmin.adminRole) {
      return {
        admin: {
          id: superAdmin.id,
          username: superAdmin.username,
          email: superAdmin.email,
          name: superAdmin.name,
          adminRole: superAdmin.adminRole,
          isMfaEnabled: superAdmin.isMfaEnabled,
          disabledAt: superAdmin.disabledAt,
        },
        session: {
          id: 'dev-session',
          token: 'dev-token',
          expiresAt: new Date(Date.now() + 86400000),
        },
      };
    }
  }

  return null;
}

export async function requireAdminPermission(
  req: NextRequest,
  action: PermissionAction
): Promise<{ auth: AdminAuthResult | null; errorResponse: NextResponse | null }> {
  const auth = await getAuthenticatedAdmin(req);

  if (!auth) {
    return {
      auth: null,
      errorResponse: NextResponse.json(
        { error: 'Unauthorized', code: 'AUTH_REQUIRED', message: 'Authentication required for administrative operations' },
        { status: 401 }
      ),
    };
  }

  if (!hasPermission(auth.admin.adminRole, action)) {
    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth.admin.id,
      action: `DENIED:${action}`,
      targetType: 'SYSTEM',
      targetId: 'RBAC',
      reason: `Role ${auth.admin.adminRole} missing permission ${action}`,
      ipAddress,
      userAgent,
      outcome: 'DENIED',
    });

    return {
      auth: null,
      errorResponse: NextResponse.json(
        { error: 'Forbidden', code: 'PERMISSION_DENIED', message: 'Generic authorization error' },
        { status: 403 }
      ),
    };
  }

  return { auth, errorResponse: null };
}
