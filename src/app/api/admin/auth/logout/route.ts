import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { createAuditEntry } from '@/lib/admin/audit';

export async function POST(req: NextRequest) {
  try {
    const token = req.cookies.get('amanah_admin_session')?.value;
    if (token) {
      const session = await prisma.adminSession.findUnique({
        where: { token },
      });

      if (session && !session.isRevoked) {
        await prisma.adminSession.update({
          where: { id: session.id },
          data: { isRevoked: true },
        });

        const ipAddress = req.headers.get('x-forwarded-for') || req.ip || null;
        const userAgent = req.headers.get('user-agent') || null;

        await createAuditEntry({
          adminId: session.adminId,
          action: 'ADMIN_LOGOUT',
          targetType: 'ADMIN_SESSION',
          targetId: session.id,
          reason: 'Administrator initiated logout',
          ipAddress,
          userAgent,
          outcome: 'SUCCESS',
        });
      }
    }

    const response = NextResponse.json({ success: true, message: 'Logged out successfully' });
    response.cookies.delete('amanah_admin_session');
    return response;
  } catch (error: any) {
    const response = NextResponse.json({ success: true, message: 'Logged out' });
    response.cookies.delete('amanah_admin_session');
    return response;
  }
}
