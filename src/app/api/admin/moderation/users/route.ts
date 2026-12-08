import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export async function GET(req: NextRequest) {
  const { errorResponse } = await requireAdminPermission(req, 'users.view');
  if (errorResponse) return errorResponse;

  const { searchParams } = new URL(req.url);
  const search = searchParams.get('search') || '';

  const users = await prisma.user.findMany({
    where: {
      OR: [
        { username: { contains: search, mode: 'insensitive' } },
        { email: { contains: search, mode: 'insensitive' } },
      ],
    },
    select: {
      id: true,
      username: true,
      email: true,
      role: true,
      createdAt: true,
      moderationStatus: true,
      suspendedUntil: true,

      _count: {
        select: {
          userViolations: true,
          reports: true,
          post: true,
          comments: true,
          videos: true,
        },
      },

      activities: {
        orderBy: { createdAt: 'desc' },
        take: 1,
        select: { createdAt: true },
      },
    },
  });

  const stats = await prisma.user.groupBy({
    by: ['moderationStatus'],
    _count: true,
  });

  return NextResponse.json({ users, stats });
}
