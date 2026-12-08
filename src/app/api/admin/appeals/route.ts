import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'appeals.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const status = searchParams.get('status') || null;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const whereClause: any = {};
    if (status) {
      whereClause.status = status;
    }

    const [appeals, totalCount] = await Promise.all([
      prisma.appeal.findMany({
        where: whereClause,
        include: {
          user: { select: { id: true, username: true, name: true, email: true } },
          reviewer: { select: { id: true, username: true, name: true } },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.appeal.count({ where: whereClause }),
    ]);

    return NextResponse.json({
      appeals,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to fetch appeals', details: error.message }, { status: 500 });
  }
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { userId, moderationActionId, userExplanation } = body;

    if (!userId || !userExplanation) {
      return NextResponse.json({ error: 'userId and userExplanation are required' }, { status: 400 });
    }

    const appeal = await prisma.appeal.create({
      data: {
        userId,
        moderationActionId: moderationActionId || null,
        userExplanation,
        status: 'SUBMITTED',
      },
    });

    return NextResponse.json({ success: true, appeal });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to create appeal', details: error.message }, { status: 500 });
  }
}
