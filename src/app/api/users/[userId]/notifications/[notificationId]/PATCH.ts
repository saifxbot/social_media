/**
 * PATCH /api/users/:userId/notifications
 *
 * Allows an authenticated user to mark all of their notifications as read.
 */

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

export async function PATCH(
  request: Request,
  props: {
    params: Promise<{
      userId: string;
      notificationId: string;
    }>;
  }
) {
  const { userId, notificationId } = await props.params;

  const [user] = await getServerUser();

  if (!user || user.id !== userId) {
    return NextResponse.json({}, { status: 401 });
  }

  let isArchive = false;
  try {
    const body = await request.json();
    if (body.action === 'archive') {
      isArchive = true;
    }
  } catch (e) {
    // ignore
  }

  await prisma.activity.update({
    where: {
      id: parseInt(notificationId, 10),
    },
    data: isArchive ? { isNotificationActive: false } : { isNotificationRead: true },
  });

  return NextResponse.json({
    success: true,
  });
}