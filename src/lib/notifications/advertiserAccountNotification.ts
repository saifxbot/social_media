import prisma from '@/lib/prisma/prisma';
import { ActivityType } from '@prisma/client';

const PLATFORM_EMAIL = 'platform-notifications@amanah.app';

type AdvertiserAccountActivityType = Extract<
  ActivityType,
  | 'ADVERTISER_ACCOUNT_SUBMITTED'
  | 'ADVERTISER_ACCOUNT_APPROVED'
  | 'ADVERTISER_ACCOUNT_REJECTED'
  | 'ADVERTISER_ACCOUNT_SUSPENDED'
  | 'ADVERTISER_WALLET_CREDITED'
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
  type: AdvertiserAccountActivityType,
  businessName: string,
  extras?: { reason?: string | null; amount?: number; currency?: string },
): string {
  const reason = extras?.reason;
  switch (type) {
    case 'ADVERTISER_ACCOUNT_SUBMITTED':
      return `Your advertiser account "${businessName}" was submitted for review. We'll notify you when it's approved.`;
    case 'ADVERTISER_ACCOUNT_APPROVED':
      return `Your advertiser account "${businessName}" was approved. You can create campaigns and run ads once your wallet has balance.`;
    case 'ADVERTISER_ACCOUNT_REJECTED':
      return reason
        ? `Your advertiser account "${businessName}" was rejected. Reason: ${reason}`
        : `Your advertiser account "${businessName}" was rejected.`;
    case 'ADVERTISER_ACCOUNT_SUSPENDED':
      return reason
        ? `Your advertiser account "${businessName}" was suspended. Reason: ${reason}`
        : `Your advertiser account "${businessName}" was suspended. Ads will stop serving.`;
    case 'ADVERTISER_WALLET_CREDITED': {
      const amount = extras?.amount ?? 0;
      const currency = extras?.currency || 'USD';
      let formatted = `${amount} ${currency}`;
      try {
        formatted = new Intl.NumberFormat(undefined, { style: 'currency', currency }).format(amount);
      } catch {
        // keep fallback
      }
      return `Your advertiser wallet was credited ${formatted}. You can use this balance to run ads.`;
    }
    default:
      return '';
  }
}

export async function notifyAdvertiserAccountOwner(params: {
  ownerId: string;
  businessName: string;
  type: AdvertiserAccountActivityType;
  reason?: string | null;
  amount?: number;
  currency?: string;
}) {
  const { ownerId, businessName, type, reason, amount, currency } = params;
  const sourceUserId = await getPlatformNotificationUserId();

  await prisma.activity.create({
    data: {
      type,
      sourceId: 0,
      sourceUserId,
      targetUserId: ownerId,
      notificationMessage: buildMessage(type, businessName, { reason, amount, currency }),
    },
  });
}
