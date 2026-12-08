import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';

/**
 * Sends signed-in users who haven't finished (or skipped) interest selection to `/interests`,
 * whichever way they signed up (email, Google, anything added later). Call from the layouts of
 * the signed-in app. Signed-out visitors are left alone; the middleware already handles them.
 */
export async function requireInterestsOnboarding() {
  const [user] = await getServerUser();
  if (!user?.id) return;

  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { interestsOnboardedAt: true },
  });
  // No row (deleted user) is not this guard's concern.
  if (!row || row.interestsOnboardedAt) return;

  const pathname = (await headers()).get('x-pathname');
  const from = pathname && pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/feed';
  redirect(`/interests?from=${encodeURIComponent(from)}`);
}
