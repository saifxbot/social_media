/**
 * GET /api/users/:userId/notifications/count
 * - Default: unread active notification count (respects preferences).
 * - ?archived=true: total archived notification count (respects preferences).
 */
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { NextResponse } from 'next/server';
import { ActivityType } from '@prisma/client';
import { visibleUserWhere } from '@/lib/user-blocks';
import { CONTENT_NOTIFICATION_TYPES } from '@/lib/notification-preferences';

export async function GET(request: Request) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });
  const userId = user.id;

  const { searchParams } = new URL(request.url);
  const archived = searchParams.get('archived') === 'true';

  // Fetch notification settings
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

  const count = await prisma.activity.count({
    where: {
      ...(archived
        ? { isNotificationActive: false }
        : { isNotificationRead: false, isNotificationActive: true }),
      targetUserId: userId,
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
  });

  return NextResponse.json(count);
}
