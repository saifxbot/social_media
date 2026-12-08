/**
 * GET /api/users/:userId/notifications
 * - Returns the notifications of an authenticated user, filtered by notification preferences.
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { toGetActivities } from '@/lib/prisma/toGetActivities';
import { NextResponse } from 'next/server';
import { FindActivityResults } from '@/types/definitions';
import { ActivityType } from '@prisma/client';
import { visibleUserWhere } from '@/lib/user-blocks';
import { CONTENT_NOTIFICATION_TYPES } from '@/lib/notification-preferences';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const userId = user.id;

  const { searchParams } = new URL(request.url);
  const limit = parseInt(searchParams.get('limit') || '5', 10);
  const cursor = parseInt(searchParams.get('cursor') || '0', 10);
  const sortDirection = (searchParams.get('sort-direction') as 'asc' | 'desc') || 'desc';
  const archived = searchParams.get('archived') === 'true';

  // 1. Fetch user's notification preferences
  const settings = await prisma.userNotificationSetting.findUnique({
    where: { userId },
  });
  const privacySettings = await prisma.userPrivacySetting.findUnique({
    where: { userId },
    select: { activityOnChannel: true },
  });

  const disabledTypes: ActivityType[] = [];
  if (settings) {
    if (!settings.subscriptions) disabledTypes.push('CREATE_FOLLOW', 'FRIEND_REQUEST_ACCEPTED');
    if (!settings.comments) disabledTypes.push('CREATE_COMMENT', 'CREATE_REPLY');
    if (!settings.likes) disabledTypes.push('POST_LIKE', 'POST_REPOST', 'COMMENT_LIKE', 'REPLY_LIKE');
    if (!settings.mentions) disabledTypes.push('POST_MENTION', 'POST_QUOTE', 'COMMENT_MENTION', 'REPLY_MENTION');
  }
  if (privacySettings?.activityOnChannel === false) {
    disabledTypes.push(...CONTENT_NOTIFICATION_TYPES);
  }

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
      ...(cursor && {
        id: {
          ...(sortDirection === 'desc' && { lt: cursor }),
          ...(sortDirection === 'asc' && { gt: cursor }),
        },
      }),
      targetUserId: userId,
      isNotificationActive: archived ? false : true,
      sourceUserId: {
        not: userId,
      },
      sourceUser: visibleUserWhere(userId),
      ...(disabledTypes.length > 0 && {
        type: {
          notIn: disabledTypes,
        },
      }),
    },
    take: limit,
    orderBy: {
      id: sortDirection,
    },
    select: {
      id: true,
      type: true,
      sourceId: true,
      targetId: true,
      createdAt: true,
      isNotificationRead: true,
      isNotificationActive: true,
      businessPageId: true,
      notificationMessage: true,
      sourceUser: selectUser,
      targetUser: selectUser,
    },
  });

  return NextResponse.json(await toGetActivities(activities));
}
