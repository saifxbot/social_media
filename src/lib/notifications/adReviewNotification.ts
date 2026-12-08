import prisma from '@/lib/prisma/prisma';
import { ActivityType } from '@prisma/client';

const PLATFORM_EMAIL = 'platform-notifications@amanah.app';

type AdReviewActivityType = Extract<
  ActivityType,
  | 'AD_CAMPAIGN_APPROVED'
  | 'AD_CAMPAIGN_REJECTED'
  | 'AD_SET_APPROVED'
  | 'AD_SET_REJECTED'
  | 'AD_APPROVED'
  | 'AD_REJECTED'
>;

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

function buildMessage(
  type: AdReviewActivityType,
  entityName: string,
  campaignName: string,
  reason?: string | null,
): string {
  switch (type) {
    case 'AD_CAMPAIGN_APPROVED':
      return `Your campaign "${campaignName}" was approved.`;
    case 'AD_CAMPAIGN_REJECTED':
      return reason
        ? `Your campaign "${campaignName}" was rejected. Reason: ${reason}`
        : `Your campaign "${campaignName}" was rejected.`;
    case 'AD_SET_APPROVED':
      return `Your ad set "${entityName}" in campaign "${campaignName}" was approved.`;
    case 'AD_SET_REJECTED':
      return reason
        ? `Your ad set "${entityName}" in campaign "${campaignName}" was rejected. Reason: ${reason}`
        : `Your ad set "${entityName}" in campaign "${campaignName}" was rejected.`;
    case 'AD_APPROVED':
      return `Your ad "${entityName}" in campaign "${campaignName}" was approved.`;
    case 'AD_REJECTED':
      return reason
        ? `Your ad "${entityName}" in campaign "${campaignName}" was rejected. Reason: ${reason}`
        : `Your ad "${entityName}" in campaign "${campaignName}" was rejected.`;
    default:
      return '';
  }
}

export async function notifyAdReviewOwner(params: {
  ownerId: string;
  entityName: string;
  campaignName: string;
  type: AdReviewActivityType;
  reason?: string | null;
}) {
  const { ownerId, entityName, campaignName, type, reason } = params;
  const sourceUserId = await getPlatformNotificationUserId();

  await prisma.activity.create({
    data: {
      type,
      sourceId: 0,
      sourceUserId,
      targetUserId: ownerId,
      notificationMessage: buildMessage(type, entityName, campaignName, reason),
    },
  });
}
