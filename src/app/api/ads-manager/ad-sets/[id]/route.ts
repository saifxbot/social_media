import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { formDataToObject } from '@/lib/formDataToObject';
import { adSetWriteSchema } from '@/lib/validations/adsManager';
import { getServerUser } from '@/lib/getServerUser';
import { getAdvertiserAccess } from '@/lib/ads/advertiserAccount';
import { enqueueAdEntityReview } from '@/lib/ads/enqueueAdEntityReview';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';

/** Requires OWNER/EDITOR on the account that owns this ad set's campaign — write access. */
async function verifyAccessToAdSet(adSetId: string) {
  const [user] = await getServerUser();
  if (!user) return null;
  const access = await getAdvertiserAccess(user.id);
  if (!access || !['OWNER', 'EDITOR'].includes(access.role)) return null;
  const adSet = await prisma.adSet.findFirst({
    where: { id: adSetId, campaign: { advertiserId: access.ownerUserId } },
    select: {
      id: true,
      campaignId: true,
      campaign: { select: { name: true, advertiserId: true } },
    },
  });
  return adSet ? { user, adSet } : null;
}

function parseDates(startDate: string, endDate: string | null) {
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return { error: 'Invalid start date.' as const };
  const end = endDate ? new Date(endDate) : null;
  if (end && Number.isNaN(end.getTime())) return { error: 'Invalid end date.' as const };
  return { start, end };
}

/** PATCH /api/ads-manager/ad-sets/[id] */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await verifyAccessToAdSet(id);
  if (!access) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  try {
    const formData = await request.formData();
    const body = adSetWriteSchema.parse(formDataToObject(formData));
    if (body.ageMin > body.ageMax) {
      return NextResponse.json({ error: 'Minimum age must not be greater than maximum age.' }, { status: 422 });
    }
    const dates = parseDates(body.startDate, body.endDate);
    if ('error' in dates) return NextResponse.json({ error: dates.error }, { status: 422 });

    const { getBillingCurrencyForUser } = await import('@/lib/ads/currency');
    const currency = await getBillingCurrencyForUser(access.user.id);

    await prisma.$transaction(async (tx) => {
      await tx.adSet.update({
        where: { id },
        data: {
          name: body.name,
          dailyBudget: body.dailyBudget,
          currency,
          bidAmount: body.bidAmount ?? 1,
          pacingType: body.pacingType ?? 'STANDARD',
          daypartHours: body.daypartHours ?? [],
          startDate: dates.start,
          endDate: dates.end,
          status: 'PENDING_REVIEW',
        },
      });
      await tx.adCampaign.update({
        where: { id: access.adSet.campaignId },
        data: { currency },
      });
      await tx.targetingRule.upsert({
        where: { adSetId: id },
        create: {
          adSetId: id,
          ageMin: body.ageMin,
          ageMax: body.ageMax,
          genders: body.genders,
          locations: body.locations,
          interests: body.interests,
          audienceIds: body.audienceIds ?? [],
        },
        update: {
          ageMin: body.ageMin,
          ageMax: body.ageMax,
          genders: body.genders,
          locations: body.locations,
          interests: body.interests,
          audienceIds: body.audienceIds ?? [],
        },
      });
    });

    await enqueueAdEntityReview({
      entityType: 'AD_SET',
      entityId: id,
      campaignId: access.adSet.campaignId,
      advertiserId: access.adSet.campaign.advertiserId,
      summary: `Updated ad set "${body.name}" in campaign "${access.adSet.campaign.name}"`,
    });

    const full = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: access.adSet.campaignId },
      select: selectAdCampaign,
    });
    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, access.user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Validation failed' }, { status: 422 });
    }
    console.error('[PATCH ad-set]', error);
    return NextResponse.json({ error: 'Failed to update ad set.' }, { status: 500 });
  }
}

/** DELETE /api/ads-manager/ad-sets/[id] */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await verifyAccessToAdSet(id);
  if (!access) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  await prisma.adSet.delete({ where: { id } });
  await prisma.adReviewRequest.updateMany({
    where: { entityType: 'AD_SET', entityId: id, status: 'PENDING' },
    data: { status: 'REJECTED', reason: 'Ad set deleted', reviewedAt: new Date() },
  });

  const full = await prisma.adCampaign.findUniqueOrThrow({
    where: { id: access.adSet.campaignId },
    select: selectAdCampaign,
  });
  return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, access.user.id));
}
