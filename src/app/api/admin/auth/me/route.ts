import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';

export async function GET(req: NextRequest) {
  try {
    const token = req.cookies.get('amanah_admin_session')?.value;
    if (!token) {
      return NextResponse.json({ authenticated: false, error: 'No active session cookie found' }, { status: 401 });
    }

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
            disabledAt: true,
            isMfaEnabled: true,
          },
        },
      },
    });

    if (!session || session.isRevoked || new Date(session.expiresAt) < new Date()) {
      return NextResponse.json({ authenticated: false, error: 'Session expired or revoked' }, { status: 401 });
    }

    if (!session.admin || session.admin.disabledAt) {
      return NextResponse.json({ authenticated: false, error: 'Administrative account disabled' }, { status: 403 });
    }

    return NextResponse.json({
      authenticated: true,
      admin: {
        id: session.admin.id,
        username: session.admin.username,
        email: session.admin.email,
        name: session.admin.name,
        adminRole: session.admin.adminRole,
      },
    });
  } catch (error: any) {
    return NextResponse.json({ authenticated: false, error: error.message }, { status: 500 });
  }
}
