import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { formDataToObject } from '@/lib/formDataToObject';
import { adSetWriteSchema } from '@/lib/validations/adsManager';
import { getServerUser } from '@/lib/getServerUser';
import { verifyAccessToCampaign } from '@/app/api/ads-manager/campaigns/verifyAccessToCampaign';
import { enqueueAdEntityReview } from '@/lib/ads/enqueueAdEntityReview';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';

function parseDates(startDate: string, endDate: string | null) {
  const start = new Date(startDate);
  if (Number.isNaN(start.getTime())) return { error: 'Invalid start date.' as const };
  const end = endDate ? new Date(endDate) : null;
  if (end && Number.isNaN(end.getTime())) return { error: 'Invalid end date.' as const };
  return { start, end };
}

/** POST /api/ads-manager/campaigns/[id]/ad-sets — add an ad set to a campaign. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  const { id } = await params;
  const campaignId = Number(id);
  if (!Number.isFinite(campaignId)) return NextResponse.json({ error: 'Invalid campaign.' }, { status: 400 });
  if (!(await verifyAccessToCampaign(campaignId, { roles: ['OWNER', 'EDITOR'] }))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  try {
    const formData = await request.formData();
    const body = adSetWriteSchema.parse(formDataToObject(formData));
    if (body.ageMin > body.ageMax) {
      return NextResponse.json({ error: 'Minimum age must not be greater than maximum age.' }, { status: 422 });
    }
    const dates = parseDates(body.startDate, body.endDate);
    if ('error' in dates) return NextResponse.json({ error: dates.error }, { status: 422 });

    const campaign = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: { name: true, advertiserId: true, currency: true },
    });

    const { getBillingCurrencyForUser } = await import('@/lib/ads/currency');
    const currency = await getBillingCurrencyForUser(user.id);

    const adSet = await prisma.adSet.create({
      data: {
        campaignId,
        name: body.name,
        dailyBudget: body.dailyBudget,
        currency,
        bidAmount: body.bidAmount ?? 1,
        pacingType: body.pacingType ?? 'STANDARD',
        daypartHours: body.daypartHours ?? [],
        startDate: dates.start,
        endDate: dates.end,
        status: 'PENDING_REVIEW',
        targeting: {
          create: {
            ageMin: body.ageMin,
            ageMax: body.ageMax,
            genders: body.genders,
            locations: body.locations,
            interests: body.interests,
            audienceIds: body.audienceIds ?? [],
          },
        },
      },
    });

    // Keep campaign row aligned if it drifted.
    if (campaign.currency !== currency) {
      await prisma.adCampaign.update({
        where: { id: campaignId },
        data: { currency },
      });
    }
    await enqueueAdEntityReview({
      entityType: 'AD_SET',
      entityId: adSet.id,
      campaignId,
      advertiserId: campaign.advertiserId,
      summary: `New ad set "${body.name}" in campaign "${campaign.name}"`,
    });

    const full = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: selectAdCampaign,
    });
    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, user.id), { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Validation failed' }, { status: 422 });
    }
    console.error('[POST ad-sets]', error);
    return NextResponse.json({ error: 'Failed to create ad set.' }, { status: 500 });
  }
}
