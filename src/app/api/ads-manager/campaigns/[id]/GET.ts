/**
 * GET /api/ads-manager/campaigns/:id
 * Campaign detail with nested ad sets and ads — visible to the account owner and any
 * invited team member (OWNER/EDITOR/VIEWER all have read access).
 */
import { NextResponse } from 'next/server';
import prisma from '@/lib/prisma/prisma';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';

export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> | { id: string } }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const resolved = await Promise.resolve(params);
  const campaignId = parseInt(resolved.id, 10);
  if (!Number.isFinite(campaignId)) {
    return NextResponse.json({ error: 'Invalid campaign id.' }, { status: 400 });
  }

  const access = await getAdvertiserAccess(user.id);

  const res = await prisma.adCampaign.findUnique({
    where: { id: campaignId },
    select: selectAdCampaign,
  });

  if (!res || !access || res.advertiserId !== access.ownerUserId) {
    return NextResponse.json({ error: 'Campaign not found.' }, { status: 404 });
  }

  return NextResponse.json<GetAdCampaign>(toGetAdCampaign(res, user.id));
}
