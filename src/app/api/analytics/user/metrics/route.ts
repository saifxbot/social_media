import { NextRequest, NextResponse } from 'next/server';
import { getUserId } from '@/lib/auth/getUserId';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { UserRole } from '@/types/definitions';

export const dynamic = 'force-dynamic';

/**
 * GET /api/analytics/user/metrics
 *   Returns the authenticated user's UserContentMetrics row.
 *   404 if not yet computed (first run hasn't happened).
 *
 * GET /api/analytics/user/metrics?userId=<id>
 *   Admin only — returns any user's metrics.
 */
export async function GET(req: NextRequest) {
  const currentUserId = await getUserId(req);

  if (!currentUserId) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
  }

  const { searchParams } = new URL(req.url);
  const queryUserId = searchParams.get('userId');

  // Resolve which user's metrics to return
  let targetUserId = currentUserId;

  if (queryUserId && queryUserId !== currentUserId) {
    // Requesting another user's metrics — admin only
    const [user] = await getServerUser();

    const dbUser = await prisma.user.findUnique({
      where: { id: currentUserId },
      select: { role: true },
    });

    if (!user || !dbUser || dbUser.role !== UserRole.ADMIN) {
      return NextResponse.json({ error: 'Forbidden' }, { status: 403 });
    }

    targetUserId = queryUserId;
  }

  const metrics = await prisma.userContentMetrics.findUnique({
    where: { userId: targetUserId },
  });

  if (!metrics) {
    return NextResponse.json({ error: 'Metrics not yet computed for this user.' }, { status: 404 });
  }

  return NextResponse.json({ metrics });
}
