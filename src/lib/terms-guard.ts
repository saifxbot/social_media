import 'server-only';
import { headers } from 'next/headers';
import { redirect } from 'next/navigation';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { CURRENT_TERMS_VERSION } from '@/lib/terms';

/**
 * Sends signed-in users who haven't accepted the current Terms to `/accept-terms`. Email
 * sign-ups accept on the form; this covers Google sign-ups and accounts created before
 * acceptance was recorded. Signed-out visitors are left alone; the middleware handles them.
 */
export async function requireTermsAcceptance() {
  const [user] = await getServerUser();
  if (!user?.id) return;

  const row = await prisma.user.findUnique({
    where: { id: user.id },
    select: { termsAcceptedAt: true, termsVersion: true, deletedAt: true },
  });
  if (!row || row.deletedAt || (row.termsAcceptedAt && row.termsVersion === CURRENT_TERMS_VERSION)) return;

  const pathname = (await headers()).get('x-pathname');
  const from = pathname && pathname.startsWith('/') && !pathname.startsWith('//') ? pathname : '/feed';
  redirect(`/accept-terms?from=${encodeURIComponent(from)}`);
}
