import { redirect } from 'next/navigation';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';

/**
 * All `/dev/*` tools require a signed-in user with User.adminRole
 * (same staff flag used elsewhere on the main app).
 */
export default async function DevToolsLayout({ children }: { children: React.ReactNode }) {
  const [user] = await getServerUser();
  if (!user?.id) {
    redirect('/login?from=/dev/modesty-lab');
  }

  const staff = await prisma.user.findUnique({
    where: { id: user.id },
    select: { adminRole: true },
  });

  if (!staff?.adminRole) {
    redirect('/403');
  }

  return children;
}
