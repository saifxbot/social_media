/**
 * POST /api/reports
 * - Reports a piece of content or a user into the admin moderation queue (checklist item 5).
 *
 * JSON body: { targetType: ReportTargetType, targetId: string | number, reason: ReportReason, description?: string }
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { withRateLimit } from '@/lib/rate-limit/withRateLimit';
import { RateLimitAction, ReportReason, ReportTargetType } from '@/types/definitions';
import { findOrCreateOpenCase, reportTargetExists } from '@/lib/moderation/reportCases';
import { maybeAutoHideReportedTarget } from '@/lib/moderation/maybeAutoHide';

const MAX_DESCRIPTION_LENGTH = 1000;

export const POST = withRateLimit(
  async (req: Request) => {
    const [user] = await getServerUser();

    if (!user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    let body: any;
    try {
      body = await req.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON body' }, { status: 400 });
    }

    const { targetType, reason } = body ?? {};
    // Report.targetId is a String column; clients send numeric content ids and String user ids.
    const targetId = body?.targetId === undefined || body?.targetId === null ? '' : String(body.targetId).trim();
    const description =
      typeof body?.description === 'string' && body.description.trim()
        ? body.description.trim().slice(0, MAX_DESCRIPTION_LENGTH)
        : null;

    if (!targetType || !targetId || !reason) {
      return NextResponse.json({ error: 'Missing required fields' }, { status: 400 });
    }

    // The admin panel's contract: reports must use the ReportTargetType / ReportReason enums.
    if (!Object.values(ReportTargetType).includes(targetType) || !Object.values(ReportReason).includes(reason)) {
      return NextResponse.json({ error: 'Invalid report target type or reason' }, { status: 400 });
    }

    if (targetType === ReportTargetType.USER && targetId === user.id) {
      return NextResponse.json({ error: 'You cannot report yourself' }, { status: 400 });
    }

    try {
      if (!(await reportTargetExists(targetType, targetId))) {
        return NextResponse.json({ error: 'The reported item was not found' }, { status: 404 });
      }

      const existingReport = await prisma.report.findFirst({
        where: { targetType, targetId, reporterId: user.id },
        select: { id: true },
      });
      if (existingReport) {
        return NextResponse.json({ error: 'You have already reported this content' }, { status: 409 });
      }

      const report = await prisma.report.create({
        data: { targetType, targetId, reason, description, reporterId: user.id },
      });

      // Group into the target's open case so it appears in the admin queue. A failure here
      // must not lose the report itself — the next report or an admin grouping links it.
      let caseId: number | null = null;
      try {
        caseId = (await findOrCreateOpenCase(targetType, targetId)).id;
      } catch (error) {
        console.error('[POST /api/reports] Failed to attach report to a moderation case', error);
      }

      void maybeAutoHideReportedTarget(targetType, targetId);

      return NextResponse.json({ success: true, report: { ...report, caseId } }, { status: 201 });
    } catch (error) {
      console.error('[POST /api/reports]', error);
      return NextResponse.json({ error: 'Failed to submit report' }, { status: 500 });
    }
  },
  {
    action: RateLimitAction.REPORT,
    requireUser: false,
  },
);
