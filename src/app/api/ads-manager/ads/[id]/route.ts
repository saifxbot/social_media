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

/** Requires OWNER/EDITOR on the account that owns this ad's campaign — write access. */
async function verifyAccessToAd(adId: string) {
  const [user] = await getServerUser();
  if (!user) return null;
  const access = await getAdvertiserAccess(user.id);
  if (!access || !['OWNER', 'EDITOR'].includes(access.role)) return null;
  const ad = await prisma.ad.findFirst({
    where: { id: adId, adSet: { campaign: { advertiserId: access.ownerUserId } } },
    select: {
      id: true,
      creativeId: true,
      adSetId: true,
      adSet: {
        select: {
          campaignId: true,
          campaign: { select: { name: true, advertiserId: true } },
        },
      },
    },
  });
  return ad ? { user, ad } : null;
}

/** PATCH /api/ads-manager/ads/[id] */
export async function PATCH(request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await verifyAccessToAd(id);
  if (!access) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  try {
    const formData = await request.formData();
    const body = adWriteSchema.parse(formDataToObject(formData));
    if (body.file && typeof body.file !== 'string' && !isValidFileType(body.file.type)) {
      return NextResponse.json({ error: 'Invalid file type.' }, { status: 415 });
    }

    const savedFile = body.file ? await saveAdCreativeFile(body.file) : null;
    const creativeFields = {
      name: body.name,
      type: body.creativeType,
      headline: body.headline,
      description: body.description || null,
      ctaText: body.ctaText,
      ctaUrl: body.ctaUrl,
    };
    const mediaFields = savedFile
      ? {
          imageUrl: body.creativeType === 'IMAGE_BANNER' ? savedFile.fileName : null,
          videoUrl: body.creativeType === 'VIDEO_AD' ? savedFile.fileName : null,
        }
      : {};

    await prisma.$transaction(async (tx) => {
      let creativeId = access.ad.creativeId;
      if (creativeId) {
        await tx.adCreative.update({
          where: { id: creativeId },
          data: { ...creativeFields, ...mediaFields },
        });
      } else if (savedFile) {
        const creative = await tx.adCreative.create({
          data: {
            campaignId: access.ad.adSet.campaignId,
            ...creativeFields,
            ...mediaFields,
          },
        });
        creativeId = creative.id;
      }

      await tx.ad.update({
        where: { id },
        data: { name: body.name, creativeId, status: 'PENDING_REVIEW' },
      });
    });

    await enqueueAdEntityReview({
      entityType: 'AD',
      entityId: id,
      campaignId: access.ad.adSet.campaignId,
      advertiserId: access.ad.adSet.campaign.advertiserId,
      summary: `Updated ad "${body.name}" in campaign "${access.ad.adSet.campaign.name}"`,
    });

    const full = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: access.ad.adSet.campaignId },
      select: selectAdCampaign,
    });
    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, access.user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      return NextResponse.json({ error: error.issues[0]?.message ?? 'Validation failed' }, { status: 422 });
    }
    console.error('[PATCH ad]', error);
    return NextResponse.json({ error: 'Failed to update ad.' }, { status: 500 });
  }
}

/** DELETE /api/ads-manager/ads/[id] */
export async function DELETE(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  const access = await verifyAccessToAd(id);
  if (!access) return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });

  await prisma.ad.delete({ where: { id } });
  await prisma.adReviewRequest.updateMany({
    where: { entityType: 'AD', entityId: id, status: 'PENDING' },
    data: { status: 'REJECTED', reason: 'Ad deleted', reviewedAt: new Date() },
  });

  const full = await prisma.adCampaign.findUniqueOrThrow({
    where: { id: access.ad.adSet.campaignId },
    select: selectAdCampaign,
  });
  return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, access.user.id));
}
