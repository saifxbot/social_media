// export { PATCH } from './PATCH';



import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';

async function verifyAccessToNotification(notificationId: number) {
  const [user] = await getServerUser();

  const count = await prisma.activity.count({
    where: {
      id: notificationId,
      targetUserId: user?.id,
    },
  });

  return count > 0;
}

export async function PATCH(
  request: Request,
  props: {
    params: Promise<{
      userId: string;
      notificationId: string;
    }>;
  }
) {
  const { notificationId } = await props.params;

  const id = parseInt(notificationId, 10);

  if (isNaN(id)) {
    return NextResponse.json(
      { error: 'Invalid notification ID' },
      { status: 400 }
    );
  }

  if (!(await verifyAccessToNotification(id))) {
    return NextResponse.json(
      { error: 'Unauthorized' },
      { status: 403 }
    );
  }

  let action: string | undefined;
  try {
    const body = await request.json();
    action = body.action;
  } catch (e) {
    // ignore
  }

  const dataToUpdate: { isNotificationActive?: boolean; isNotificationRead?: boolean } = {};
  if (action === 'archive') {
    dataToUpdate.isNotificationActive = false;
  } else if (action === 'unarchive') {
    dataToUpdate.isNotificationActive = true;
  } else {
    dataToUpdate.isNotificationRead = true;
  }

  await prisma.activity.update({
    where: {
      id,
    },
    data: dataToUpdate,
  });

  return NextResponse.json({
    success: true,
  });
}