import 'server-only';
import prisma from '@/lib/prisma/prisma';

export async function canViewUserSubscriptions({
  viewerId,
  ownerId,
}: {
  viewerId?: string;
  ownerId: string;
}): Promise<boolean> {
  if (viewerId === ownerId) return true;

  const settings = await prisma.userPrivacySetting.findUnique({
    where: { userId: ownerId },
    select: { privateSubscriptions: true },
  });

  return settings?.privateSubscriptions === false;
}
