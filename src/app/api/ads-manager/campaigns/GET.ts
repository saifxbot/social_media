/**
 * GET /api/ads-manager/campaigns
 * - Returns the advertiser account's campaigns (owner + any invited team member share the
 *   same list), newest first. This is the data behind the campaign list/dashboard.
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';

export async function GET() {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const access = await getAdvertiserAccess(user.id);
  if (!access) return NextResponse.json<GetAdCampaign[]>([]);

  const res = await prisma.adCampaign.findMany({
    where: { advertiserId: access.ownerUserId },
    orderBy: { createdAt: 'desc' },
    select: selectAdCampaign,
  });

  const campaigns = res.map((campaign) => toGetAdCampaign(campaign, user.id));
  return NextResponse.json<GetAdCampaign[]>(campaigns);
}
