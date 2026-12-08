import prisma from '@/lib/prisma/prisma';

const PLATFORM_EMAIL = 'platform-notifications@amanah.app';

/**
 * The "Amanah" account system notifications are sent from (the same account the
 * business-page, ad-review and advertiser notifications use), created on first use.
 */
export async function getPlatformNotificationUserId(): Promise<string> {
  const user = await prisma.user.upsert({
    where: { email: PLATFORM_EMAIL },
    create: { email: PLATFORM_EMAIL, username: 'amanah_platform', name: 'Amanah' },
    update: {},
    select: { id: true },
  });
  return user.id;
}
