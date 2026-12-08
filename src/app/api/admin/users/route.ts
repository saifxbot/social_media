import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { sanitizeUserRecord } from '@/lib/admin/rbac';
import { UserModerationStatus } from '@prisma/client';

export async function GET(req: NextRequest) {
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.view');
  if (errorResponse) return errorResponse;

  try {
    const { searchParams } = new URL(req.url);
    const query = searchParams.get('query') || '';
    const status = searchParams.get('status') as UserModerationStatus | null;
    const page = Math.max(1, parseInt(searchParams.get('page') || '1', 10));
    const limit = Math.min(100, Math.max(1, parseInt(searchParams.get('limit') || '20', 10)));
    const skip = (page - 1) * limit;

    const whereClause: any = {};

    if (status) {
      whereClause.moderationStatus = status;
    }

    if (query.trim()) {
      const q = query.trim();
      whereClause.OR = [
        { id: q },
        { username: { contains: q, mode: 'insensitive' } },
        { name: { contains: q, mode: 'insensitive' } },
        { email: { contains: q, mode: 'insensitive' } },
        { phoneNumber: { contains: q, mode: 'insensitive' } },
      ];
    }

    const [users, totalCount] = await Promise.all([
      prisma.user.findMany({
        where: whereClause,
        select: {
          id: true,
          username: true,
          email: true,
          name: true,
          image: true,
          role: true,
          adminRole: true,
          phoneNumber: true,
          emailVerified: true,
          moderationStatus: true,
          suspendedUntil: true,
          restrictedUntil: true,
          deletedAt: true,
          moderationNote: true,
          createdAt: true,
          _count: {
            select: {
              post: true,
              videos: true,
              comments: true,
              reports: true,
              userViolations: true,
            },
          },
        },
        orderBy: { createdAt: 'desc' },
        skip,
        take: limit,
      }),
      prisma.user.count({ where: whereClause }),
    ]);

    const sanitizedUsers = users.map((u) => sanitizeUserRecord(u, auth!.admin.adminRole));

    return NextResponse.json({
      users: sanitizedUsers,
      pagination: {
        page,
        limit,
        totalCount,
        totalPages: Math.ceil(totalCount / limit),
      },
    });
  } catch (error: any) {
    return NextResponse.json({ error: 'Failed to search users', details: error.message }, { status: 500 });
  }
}
