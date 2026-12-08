import 'server-only';

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { cookies } from 'next/headers';
import { redirect } from 'next/navigation';
import { UserRole } from '@/types/definitions';

/**
 * Helper function to verify if the requesting user is an administrator.
 */
export async function useUserIsAdmin() {
  const cookieStore = await cookies();
  const adminToken = cookieStore.get('amanah_admin_session')?.value;

  if (adminToken) {
    const adminSession = await prisma.adminSession.findUnique({
      where: { token: adminToken },
      include: { admin: true },
    });

    if (
      adminSession &&
      !adminSession.isRevoked &&
      adminSession.admin?.adminRole &&
      !adminSession.admin.disabledAt &&
      adminSession.expiresAt > new Date()
    ) {
      return adminSession.admin;
    }
  }

  const [user] = await getServerUser();

  if (user?.id) {
    const res = await prisma.user.findUnique({
      where: {
        id: user.id,
      },
      select: {
        username: true,
        name: true,
        role: true,
        adminRole: true,
      },
    });

    if (!res) return;

    if (!res.username || !res.name) {
      redirect('/setup');
    }

    if (res.adminRole || res.role === UserRole.ADMIN || res.role === 'ADMIN' as any) {
      return res;
    }

    redirect('/feed?error=unauthorized');
  }
}
