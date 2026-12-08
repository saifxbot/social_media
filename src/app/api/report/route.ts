/**
 * POST /api/report — kept as an alias of POST /api/reports (the endpoint the admin panel
 * contract names) so existing clients, e.g. installed mobile builds, keep working.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { RateLimitAction } from '@/types/definitions';

export const POST = withRateLimit(
  async (req: Request) => {
    const [user] = await getServerUser();

    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await req.json();
    const { targetType, reason, description } = body;
    // Report.targetId is a String column; existing clients send numeric content ids,
    // which Prisma would reject for a String field.
    const targetId = body.targetId === undefined || body.targetId === null ? '' : String(body.targetId).trim();

    if (!targetType || !targetId || !reason) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    try {
      // if targetType, targetId and reporterId is same then return already report error
      const existingReport = await prisma.report.findFirst({
        where: {
          targetType,
          targetId,
          reporterId: user.id,
        },
      });
      if (existingReport) {
        return NextResponse.json({ error: 'You have already reported this content' }, { status: 409 });
      }

      const report = await prisma.report.create({
        data: {
          targetType,
          targetId,
          reason,
          description,
          reporterId: user?.id,
        },
      });

      return NextResponse.json({ success: true, report });
    } catch (error: any) {
      return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 });
    }
  },
  {
    action: RateLimitAction.REPORT,
    requireUser: false,
  },
);
