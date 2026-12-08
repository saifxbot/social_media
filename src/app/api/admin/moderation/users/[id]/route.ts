import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';

export async function GET(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  const { errorResponse } = await requireAdminPermission(req, 'users.view');
  if (errorResponse) return errorResponse;

  const { id } = await props.params;
  const user = await prisma.user.findUnique({
    where: { id },
    // Never send credentials to the client, even to an admin.
    omit: { password: true, mfaSecret: true, googleRefreshToken: true },
    include: {
      userViolations: {
        orderBy: { createdAt: 'desc' },
        take: 10,
      },
      moderationActions: {
        orderBy: { createdAt: 'desc' },
        take: 10,
        include: {
          moderator: { select: { username: true } },
        },
      },
    },
  });

  return NextResponse.json(user);
}
