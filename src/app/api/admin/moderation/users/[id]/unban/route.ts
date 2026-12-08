import prisma from '@/lib/prisma/prisma';
import { NextRequest, NextResponse } from 'next/server';
import { requireAdminPermission } from '@/lib/admin/middleware-auth';
import { syncSanctionCache } from '@/lib/moderation/sanctionCache';

export async function POST(req: NextRequest, props: { params: Promise<{ id: string }> }) {
  // Admin-panel session with the matching permission (not just any signed-in user).
  const { auth, errorResponse } = await requireAdminPermission(req, 'users.restore');
  if (errorResponse) return errorResponse;
  const moderator = auth!.admin;

  const { id } = await props.params;

  let body;
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const { note } = body;

  await prisma.$transaction([
    prisma.user.update({
      where: { id },
      data: {
        moderationStatus: 'ACTIVE',
        suspendedUntil: null,
      },
    }),

    prisma.moderationAction.create({
      data: {
        actionType: 'RESTORE_CONTENT',
        targetType: 'USER',
        targetId: id,
        moderatorId: moderator.id,
        note: note ?? 'User unbanned',
      },
    }),
  ]);

  // Lift the immediate sign-out (checklist item 7).
  await syncSanctionCache(id, 'ACTIVE');

  return NextResponse.json({ success: true });
}
