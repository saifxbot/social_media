import type { AdvertiserMemberRole } from '@prisma/client';
import { getServerUser } from '@/lib/getServerUser';
import prisma from '@/lib/prisma/prisma';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';

/**
 * Resolves access via the advertiser account (owner OR any invited team member), not raw
 * user-id equality — `AdCampaign.advertiserId` always points at the account owner, so
 * invited Editors/Viewers (a different user id) need this to reach the owner's campaigns.
 * Pass `roles` to additionally require the caller's account role be one of the given roles
 * (e.g. write actions should pass `{ roles: ['OWNER', 'EDITOR'] }`); omit for read access,
 * open to any team member.
 */
export const verifyAccessToCampaign = async (
  campaignId: number,
  options?: { roles?: AdvertiserMemberRole[] },
) => {
  const [user] = await getServerUser();
  if (!user) return false;

  const access = await getAdvertiserAccess(user.id);
  if (!access) return false;

  if (options?.roles && !options.roles.includes(access.role)) return false;

  const count = await prisma.adCampaign.count({
    where: {
      id: campaignId,
      advertiserId: access.ownerUserId,
    },
  });

  return count > 0;
};
