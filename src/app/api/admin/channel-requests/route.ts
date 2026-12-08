import { NextRequest, NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export const dynamic = 'force-dynamic';

const VALID_STATUSES = ['PENDING', 'APPROVED', 'REJECTED'] as const;
type RequestStatus = (typeof VALID_STATUSES)[number];

export async function GET(request: NextRequest) {
  const { errorResponse } = await requireAdminPermission(request, 'content.view');
  if (errorResponse) return errorResponse;

  try {
    const statusParam = request.nextUrl.searchParams.get('status')?.toUpperCase();
    const statusFilter: RequestStatus = VALID_STATUSES.includes(statusParam as RequestStatus)
      ? (statusParam as RequestStatus)
      : 'PENDING';

    const [requests, pending, approved, rejected] = await Promise.all([
      prisma.channelRequest.findMany({
        where: { status: statusFilter },
        orderBy: { createdAt: 'desc' },
        include: {
          user: {
            select: {
              id: true,
              name: true,
              email: true,
              username: true,
              profilePhoto: true,
              phoneNumber: true,
              bio: true,
              createdAt: true,
            },
          },
        },
      }),
      prisma.channelRequest.count({ where: { status: 'PENDING' } }),
      prisma.channelRequest.count({ where: { status: 'APPROVED' } }),
      prisma.channelRequest.count({ where: { status: 'REJECTED' } }),
    ]);

    return NextResponse.json({
      requests,
      counts: { pending, approved, rejected },
    });
  } catch (error) {
    console.error('Error fetching channel requests:', error);
    return NextResponse.json({ error: 'Failed to fetch requests' }, { status: 500 });
  }
}
