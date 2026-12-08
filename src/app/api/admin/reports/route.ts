import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { ModerationCaseStatus, ReportTargetType } from '@prisma/client';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'reports.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') as ModerationCaseStatus | null;
    const category = searchParams.get('category');
    const assignedTo = searchParams.get('assignedTo');
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const whereClause: any = {};

    if (status) {
      whereClause.status = status;
    } else {
      // Default work queue: open / escalated cases only
      whereClause.status = { in: ['NEW', 'UNDER_REVIEW', 'ESCALATED'] };
    }

    if (assignedTo) {
      whereClause.assignedModeratorId = assignedTo === 'me' ? auth!.admin.id : assignedTo;
    }

    const [cases, totalCount] = await Promise.all([
      prisma.moderationCase.findMany({
        where: whereClause,
        include: {
          assignedModerator: { select: { id: true, username: true, name: true } },
          reports: {
            include: {
              reporter: { select: { id: true, username: true, name: true } },
            },
          },
        },
        orderBy: [{ priorityScore: 'desc' }, { createdAt: 'asc' }],
        skip,
        take: limit,
      }),
      prisma.moderationCase.count({ where: whereClause }),
    ]);

    // SLA indication helper
    const now = new Date();
    const formattedCases = cases.map((c) => {
      const isOverdue = c.status !== 'CLOSED' && c.status !== 'ACTION_TAKEN' && c.status !== 'NO_VIOLATION' &&
        new Date(c.createdAt).getTime() < now.getTime() - 24 * 60 * 60 * 1000;
      return {
        ...c,
        reportCount: c.reports.length,
        isOverdue,
      };
    });

    return NextResponse.json({
      cases: formattedCases,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch moderation reports queue', details: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  // Can be called to assign or group a report into a ModerationCase
  const { auth, errorResponse } = await requireAdminPermission(req, 'reports.resolve');
  if (errorResponse) return errorResponse;

  try {
    const body = await req.json();
    const { targetType, targetId, caseId, action } = body;

    if (action === 'CLAIM' && caseId) {
      const updatedCase = await prisma.moderationCase.update({
        where: { id: caseId },
        data: {
          assignedModeratorId: auth!.admin.id,
          status: ModerationCaseStatus.UNDER_REVIEW,
        },
      });

      return NextResponse.json({ success: true, case: updatedCase });
    }

    if (targetType && targetId) {
      // Group duplicate reports or create case (RPT-006)
      let existingCase = await prisma.moderationCase.findFirst({
        where: {
          targetType: targetType as ReportTargetType,
          targetId: String(targetId),
          status: { in: ['NEW', 'UNDER_REVIEW'] },
        },
      });

      if (!existingCase) {
        existingCase = await prisma.moderationCase.create({
          data: {
            targetType: targetType as ReportTargetType,
            targetId: String(targetId),
            status: ModerationCaseStatus.NEW,
            priorityScore: 10,
          },
        });
      }

      return NextResponse.json({ success: true, case: existingCase });
    }

    return NextResponse.json({ error: 'Invalid parameters' }, { status: 400 });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to process report case', details: error.message }, { status: 500 });
  }
}
