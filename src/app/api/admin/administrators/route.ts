import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { createAuditEntry } from '@/lib/admin/audit';
import { AdminRole } from '@prisma/client';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'admins.manage');
  if (errorResponse) return errorResponse;

  try {
    const administrators = await prisma.user.findMany({
      where: { adminRole: { not: null } },
      select: {
        id: true,
        username: true,
        email: true,
        name: true,
        adminRole: true,
        isMfaEnabled: true,
        disabledAt: true,
        createdAt: true,
        _count: {
          select: { adminSessions: true },
        },
      },
      orderBy: { createdAt: 'desc' },
    });

    return NextResponse.json({ administrators });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch administrators', details: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'admins.manage');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { userId, email, username, name, adminRole } = body;

    // RBAC-004: Only Super Admin may grant high-risk permissions or create admin accounts
    if (auth!.admin.adminRole !== 'SUPER_ADMIN') {
      return NextResponse.json({ error: 'Only Super Administrators can create administrative accounts' }, { status: 403 });
    }

    if (userId) {
      const existingUser = await prisma.user.findUnique({ where: { id: userId } });
      if (!existingUser) {
        return NextResponse.json({ error: 'User not found' }, { status: 404 });
      }

      const updatedUser = await prisma.user.update({
        where: { id: userId },
        data: { adminRole: adminRole as AdminRole },
      });

      return NextResponse.json({ success: true, administrator: updatedUser });
    }

    if (!email || !username || !adminRole) {
      return NextResponse.json({ error: 'Email, username, and valid adminRole are required' }, { status: 400 });
    }

    const existingUser = await prisma.user.findFirst({
      where: {
        OR: [
          { email: email.toLowerCase() },
          { username: username.toLowerCase() },
        ],
      },
    });

    if (existingUser) {
      return NextResponse.json({ error: 'Email or username already in use' }, { status: 400 });
    }

    const newAdmin = await prisma.user.create({
      data: {
        email: email.toLowerCase(),
        username: username.toLowerCase(),
        name: name || username,
        adminRole: adminRole as AdminRole,
        isMfaEnabled: false,
      },
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: 'CREATE_ADMIN_ACCOUNT',
      targetType: 'ADMIN',
      targetId: newAdmin.id,
      reason: `Created new ${adminRole} administrator account for ${email}`,
      previousState: null,
      newState: { email, username, adminRole },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true, administrator: newAdmin });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to create administrator account', details: error.message }, { status: 500 });
  }
}

export async function PATCH(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'admins.manage');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { targetAdminId, action, adminRole } = body;

    if (!targetAdminId || !action) {
      return NextResponse.json({ error: 'targetAdminId and action are required' }, { status: 400 });
    }

    if (targetAdminId === auth!.admin.id && (action === 'DISABLE' || action === 'CHANGE_ROLE')) {
      return NextResponse.json({ error: 'Administrators cannot alter their own privilege level or disable themselves.' }, { status: 400 });
    }

    const targetAdmin = await prisma.user.findUnique({ where: { id: targetAdminId } });
    if (!targetAdmin) {
      return NextResponse.json({ error: 'Administrator not found' }, { status: 404 });
    }

    let updateData: any = {};
    if (action === 'DISABLE') {
      updateData = { disabledAt: new Date() };

      await prisma.adminSession.updateMany({
        where: { adminId: targetAdminId, isRevoked: false },
        data: { isRevoked: true },
      });
    } else if (action === 'ENABLE') {
      updateData = { disabledAt: null };
    } else if (action === 'CHANGE_ROLE') {
      if (!adminRole) return NextResponse.json({ error: 'adminRole required' }, { status: 400 });
      updateData = { adminRole: adminRole as AdminRole };
    }

    const updatedAdmin = await prisma.user.update({
      where: { id: targetAdminId },
      data: updateData,
    });

    const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
    const userAgent = req.headers.get('user-agent') || null;

    await createAuditEntry({
      adminId: auth!.admin.id,
      action: `${action}_ADMIN_ACCOUNT`,
      targetType: 'ADMIN',
      targetId: targetAdminId,
      reason: `Super Admin executed ${action} on administrator ${targetAdminId}`,
      previousState: { disabledAt: targetAdmin.disabledAt, adminRole: targetAdmin.adminRole },
      newState: { disabledAt: updatedAdmin.disabledAt, adminRole: updatedAdmin.adminRole },
      ipAddress,
      userAgent,
    });

    return NextResponse.json({ success: true, administrator: updatedAdmin });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to update administrator account', details: error.message }, { status: 500 });
  }
}
