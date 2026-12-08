import { ActivityType } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';

export const CONTENT_NOTIFICATION_TYPES: ActivityType[] = [
  'POST_LIKE',
  'POST_REPOST',
  'POST_QUOTE',
  'POST_MENTION',
  'CREATE_COMMENT',
  'COMMENT_LIKE',
  'COMMENT_MENTION',
  'CREATE_REPLY',
  'REPLY_LIKE',
  'REPLY_MENTION',
];

export async function shouldCreateContentNotification({
  sourceUserId,
  targetUserId,
}: {
  sourceUserId: string;
  targetUserId: string;
}): Promise<boolean> {
  if (sourceUserId === targetUserId) return false;

  const settings = await prisma.userPrivacySetting.findUnique({
    where: { userId: targetUserId },
    select: { activityOnChannel: true },
  });

  return settings?.activityOnChannel !== false;
}

export async function getContentNotificationRecipientIds(userIds: string[]): Promise<string[]> {
  const uniqueUserIds = [...new Set(userIds)];
  if (uniqueUserIds.length === 0) return [];

  const disabledSettings = await prisma.userPrivacySetting.findMany({
    where: {
      userId: { in: uniqueUserIds },
      activityOnChannel: false,
    },
    select: { userId: true },
  });
  const disabledUserIds = new Set(disabledSettings.map(({ userId }) => userId));

  return uniqueUserIds.filter((userId) => !disabledUserIds.has(userId));
}
