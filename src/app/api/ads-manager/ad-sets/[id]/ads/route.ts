import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { formDataToObject } from '@/lib/formDataToObject';
import { isValidFileType } from '@/lib/isValidFileType';
import { adWriteSchema } from '@/lib/validations/adsManager';
import { saveAdCreativeFile } from '@/lib/storage/saveAdCreativeFile';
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

/** POST /api/ads-manager/ad-sets/[id]/ads — add an ad under an ad set. */
export async function POST(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id: adSetId } = await params;
  const access = await verifyAccessToAdSet(adSetId);
  if (!access) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  try {
    const formData = await request.formData();
    const body = adWriteSchema.parse(formDataToObject(formData));
    if (!body.file) {
      return NextResponse.json({ error: 'Add an image or video for the ad.' }, { status: 422 });
    }
    if (typeof body.file !== 'string' && !isValidFileType(body.file.type)) {
      return NextResponse.json({ error: 'Invalid file type.' }, { status: 415 });
    }

    const { fileName } = await saveAdCreativeFile(body.file);

    const ad = await prisma.$transaction(async (tx) => {
      const creative = await tx.adCreative.create({
        data: {
          campaignId: access.adSet.campaignId,
          name: body.name,
          type: body.creativeType,
          headline: body.headline,
          description: body.description || null,
          ctaText: body.ctaText,
          ctaUrl: body.ctaUrl,
          imageUrl: body.creativeType === 'IMAGE_BANNER' ? fileName : null,
          videoUrl: body.creativeType === 'VIDEO_AD' ? fileName : null,
        },
      });

      return tx.ad.create({
        data: {
          adSetId,
          name: body.name,
          status: 'PENDING_REVIEW',
          creativeId: creative.id,
        },
      });
    });

    await enqueueAdEntityReview({
      entityType: 'AD',
      entityId: ad.id,
      campaignId: access.adSet.campaignId,
      advertiserId: access.adSet.campaign.advertiserId,
      summary: `New ad "${body.name}" in campaign "${access.adSet.campaign.name}"`,
    });

    const full = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: access.adSet.campaignId },
      select: selectAdCampaign,
    });
    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, access.user.id), { status: 201 });
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Validation failed' }, { status: 422 });
    }
    console.error('[POST ads]', error);
    return NextResponse.json({ error: 'Failed to create ad.' }, { status: 500 });
  }
}
