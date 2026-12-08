/**
 * GET /api/users/:userId/activity
 * - Returns the activity logs of the authenticated user.
 */

import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { toGetActivities } from '@/lib/prisma/toGetActivities';
import { NextResponse } from 'next/server';
import { FindActivityResults } from '@/types/definitions';
import { visibleUserWhere } from '@/lib/user-blocks';
import { genderVisibilityWhere } from '@/lib/genderRestriction';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const userId = user.id;

  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '5', 10);
  const cursor = parseInt(searchParams.get('cursor') || '0', 10);
  const genderVisibleUsers = await genderVisibilityWhere(userId);

  const selectUser = {
    select: {
      id: true,
      username: true,
      name: true,
      profilePhoto: true,
      gender: true,
    },
  };
  const activities: FindActivityResults = await prisma.activity.findMany({
    where: {
      sourceUserId: userId,
      targetUser: { AND: [visibleUserWhere(userId), genderVisibleUsers] },
    },
    select: {
      id: true,
      type: true,
      sourceId: true,
      targetId: true,
      createdAt: true,
      isNotificationRead: true,
      businessPageId: true,
      notificationMessage: true,
      sourceUser: selectUser,
      targetUser: selectUser,
    },
    take: limit,
    skip: cursor ? 1 : undefined,
    cursor: cursor
      ? {
          id: cursor,
        }
      : undefined,
    orderBy: {
      id: 'desc',
    },
  });

  return NextResponse.json(await toGetActivities(activities));
}
