import prisma from '@/lib/prisma/prisma';
import { ActivityType } from '@prisma/client';

const PLATFORM_EMAIL = 'platform-notifications@amanah.app';

async function getPlatformNotificationUserId(): Promise<string> {
  const user = await prisma.user.upsert({
    where: { email: PLATFORM_EMAIL },
    create: {
      email: PLATFORM_EMAIL,
      username: 'amanah_platform',
      name: 'Amanah',
    },
    update: {},
    select: { id: true },
  });
  return user.id;
}

function buildNotificationMessage(
  type: ActivityType,
  pageName: string,
  reason?: string | null,
  restored?: boolean,
): string {
  switch (type) {
    case 'BUSINESS_PAGE_APPROVED':
      if (restored) {
        return `Your business page "${pageName}" has been restored and is live again.`;
      }
      return `Your business page "${pageName}" has been approved. You can now publish posts and grow your audience.`;
    case 'BUSINESS_PAGE_REJECTED':
      return reason
        ? `Your business page "${pageName}" was not approved. Reason: ${reason}`
        : `Your business page "${pageName}" was not approved.`;
    case 'BUSINESS_PAGE_BLOCKED':
      return reason
        ? `Your business page "${pageName}" has been blocked and is hidden from the public. Reason: ${reason}`
        : `Your business page "${pageName}" has been blocked and is hidden from the public.`;
    default:
      return '';
  }
}

export async function notifyBusinessPageOwner(params: {
  ownerId: string;
  pageId: string;
  pageName: string;
  type: Extract<
    ActivityType,
    'BUSINESS_PAGE_APPROVED' | 'BUSINESS_PAGE_REJECTED' | 'BUSINESS_PAGE_BLOCKED'
  >;
  reason?: string | null;
  restored?: boolean;
}) {
  const { ownerId, pageId, pageName, type, reason, restored } = params;
  const sourceUserId = await getPlatformNotificationUserId();
  const notificationMessage = buildNotificationMessage(type, pageName, reason, restored);

  await prisma.activity.create({
    data: {
      type,
      sourceId: 0,
      sourceUserId,
      targetUserId: ownerId,
      businessPageId: pageId,
      notificationMessage,
    },
  });
}
