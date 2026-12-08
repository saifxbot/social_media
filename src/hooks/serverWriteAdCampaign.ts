import { NextResponse } from 'next/server';
import { z } from 'zod';
import prisma from '@/lib/prisma/prisma';
import { formDataToObject } from '@/lib/formDataToObject';
import { isValidFileType } from '@/lib/isValidFileType';
import { adCampaignWriteSchema } from '@/lib/validations/adsManager';
import { saveAdCreativeFile } from '@/lib/storage/saveAdCreativeFile';
import { getServerUser } from '@/lib/getServerUser';
import { selectAdCampaign } from '@/lib/prisma/selectAdCampaign';
import { toGetAdCampaign } from '@/lib/prisma/toGetAdCampaign';
import { GetAdCampaign } from '@/types/definitions';
import { verifyAccessToCampaign } from '@/app/api/ads-manager/campaigns/verifyAccessToCampaign';
import { enqueueAdEntityReview, hasPendingCampaignReview } from '@/lib/ads/enqueueAdEntityReview';

type Props =
  | {
      formData: FormData;
      type: 'create';
      campaignId?: undefined;
    }
  | {
      formData: FormData;
      type: 'edit';
      campaignId: number;
    };

/**
 * Creates a campaign with its first ad set + ad, or updates campaign-level fields
 * plus the first ad set/ad when editing via the full wizard.
 *
 * Review policy:
 * - First create → one CAMPAIGN review (whole package).
 * - Wizard edit while that CAMPAIGN review is still pending → refresh the same CAMPAIGN review.
 * - Wizard edit after initial review is gone → separate AD_SET / AD reviews.
 * - Extra ad sets/ads (dedicated endpoints) always get their own AD_SET / AD reviews.
 */
export async function serverWriteAdCampaign({ formData, type, campaignId }: Props) {
  const [user] = await getServerUser();
  if (!user) return NextResponse.json({}, { status: 401 });

  if (type === 'edit' && !(await verifyAccessToCampaign(campaignId, { roles: ['OWNER', 'EDITOR'] }))) {
    return NextResponse.json({ error: 'Unauthorized' }, { status: 403 });
  }

  // Campaigns are always attributed to the advertiser account owner (AdCampaign.advertiserId),
  // never the individual team member submitting — so invited Editors' campaigns stay visible
  // account-wide instead of landing under the editor's own id.
  let ownerUserId = user.id;

  if (type === 'create') {
    const { requireApprovedAdvertiser } = await import('@/lib/ads/advertiserAccount');
    const gate = await requireApprovedAdvertiser(user.id);
    if (!gate.ok) {
      return NextResponse.json({ error: gate.message, code: gate.code }, { status: gate.httpStatus });
    }
    ownerUserId = gate.access.ownerUserId;
  }

  try {
    const body = adCampaignWriteSchema.parse(formDataToObject(formData));
    const { getBillingCurrencyForUser } = await import('@/lib/ads/currency');
    // Wallet currency is canonical — ignore client-submitted currency (prevents PKR wallet / USD budget mismatch).
    const currency = await getBillingCurrencyForUser(user.id);
    const {
      name,
      objective,
      contentCategory,
      adSetName,
      dailyBudget,
      lifetimeBudget = 0,
      bidAmount = 1,
      pacingType = 'STANDARD',
      daypartHours = [],
      startDate,
      endDate,
      ageMin,
      ageMax,
      genders,
      locations,
      interests,
      audienceIds = [],
      adName,
      creativeType,
      headline,
      description,
      ctaText,
      ctaUrl,
      file,
    } = body;

    if (ageMin > ageMax) {
      return NextResponse.json({ error: 'Minimum age must not be greater than maximum age.' }, { status: 422 });
    }

    if (file && typeof file !== 'string' && !isValidFileType(file.type)) {
      return NextResponse.json({ error: 'Invalid file type.' }, { status: 415 });
    }

    const start = new Date(startDate);
    if (Number.isNaN(start.getTime())) {
      return NextResponse.json({ error: 'Invalid start date.' }, { status: 422 });
    }
    const end = endDate ? new Date(endDate) : null;
    if (end && Number.isNaN(end.getTime())) {
      return NextResponse.json({ error: 'Invalid end date.' }, { status: 422 });
    }

    const creativeFields = {
      name: adName,
      type: creativeType,
      headline,
      description: description || null,
      ctaText,
      ctaUrl,
    };

    if (type === 'create') {
      if (!file) {
        return NextResponse.json({ error: 'Add an image or video for the ad.' }, { status: 422 });
      }
      const { fileName } = await saveAdCreativeFile(file);

      const campaign = await prisma.$transaction(async (tx) => {
        const created = await tx.adCampaign.create({
          data: {
            name,
            objective,
            contentCategory,
            advertiserId: ownerUserId,
            // Lifetime cap only — daily spend limit lives on the ad set (Facebook-style).
            budget: lifetimeBudget > 0 ? lifetimeBudget : 0,
            currency,
            startDate: start,
            endDate: end,
            status: 'DRAFT',
            updatedAt: new Date(),
          },
        });

        const creative = await tx.adCreative.create({
          data: {
            campaignId: created.id,
            ...creativeFields,
            imageUrl: creativeType === 'IMAGE_BANNER' ? fileName : null,
            videoUrl: creativeType === 'VIDEO_AD' ? fileName : null,
          },
        });

        const adSet = await tx.adSet.create({
          data: {
            campaignId: created.id,
            name: adSetName,
            dailyBudget,
            currency,
            bidAmount,
            pacingType,
            daypartHours,
            startDate: start,
            endDate: end,
            status: 'PENDING_REVIEW',
            targeting: {
              create: { ageMin, ageMax, genders, locations, interests, audienceIds },
            },
            ads: { create: { name: adName, status: 'PENDING_REVIEW', creativeId: creative.id } },
          },
          select: { id: true, ads: { select: { id: true }, take: 1 } },
        });

        return { campaignId: created.id, adSetId: adSet.id, adId: adSet.ads[0]?.id };
      });

      // Auto-policy + human queue outside the transaction.
      await enqueueAdEntityReview({
        entityType: 'CAMPAIGN',
        entityId: String(campaign.campaignId),
        campaignId: campaign.campaignId,
        advertiserId: ownerUserId,
        summary: `New campaign "${name}" (ad set "${adSetName}", ad "${adName}")`,
      });

      const full = await prisma.adCampaign.findUniqueOrThrow({
        where: { id: campaign.campaignId },
        select: selectAdCampaign,
      });
      return NextResponse.json<GetAdCampaign>(toGetAdCampaign(full, user.id));
    }

    // type === 'edit' — update campaign + first ad set/ad (wizard path)
    const existing = await prisma.adCampaign.findUniqueOrThrow({
      where: { id: campaignId },
      select: {
        advertiserId: true,
        adSets: {
          take: 1,
          orderBy: { createdAt: 'asc' },
          select: {
            id: true,
            targeting: { select: { adSetId: true } },
            ads: { take: 1, orderBy: { createdAt: 'asc' }, select: { id: true, creativeId: true } },
          },
        },
      },
    });

    const existingAdSet = existing.adSets[0];
    const existingAd = existingAdSet?.ads[0];
    const savedFile = file ? await saveAdCreativeFile(file) : null;

    const result = await prisma.$transaction(async (tx) => {
      await tx.adCampaign.update({
        where: { id: campaignId },
        data: {
          name,
          objective,
          contentCategory,
          budget: lifetimeBudget > 0 ? lifetimeBudget : 0,
          currency,
          startDate: start,
          endDate: end,
          updatedAt: new Date(),
        },
      });

      let creativeId = existingAd?.creativeId ?? null;
      const mediaFields = savedFile
        ? {
            imageUrl: creativeType === 'IMAGE_BANNER' ? savedFile.fileName : null,
            videoUrl: creativeType === 'VIDEO_AD' ? savedFile.fileName : null,
          }
        : {};

      if (creativeId) {
        await tx.adCreative.update({ where: { id: creativeId }, data: { ...creativeFields, ...mediaFields } });
      } else if (savedFile) {
        const creative = await tx.adCreative.create({
          data: { campaignId, ...creativeFields, ...mediaFields },
        });
        creativeId = creative.id;
      }

      if (existingAdSet) {
        await tx.adSet.update({
          where: { id: existingAdSet.id },
          data: {
            name: adSetName,
            dailyBudget,
            currency,
            bidAmount,
            pacingType,
            daypartHours,
            startDate: start,
            endDate: end,
            status: 'PENDING_REVIEW',
          },
        });

        await tx.targetingRule.upsert({
          where: { adSetId: existingAdSet.id },
          create: {
            adSetId: existingAdSet.id,
            ageMin,
            ageMax,
            genders,
            locations,
            interests,
            audienceIds,
          },
          update: { ageMin, ageMax, genders, locations, interests, audienceIds },
        });

        if (existingAd) {
          await tx.ad.update({
            where: { id: existingAd.id },
            data: { name: adName, creativeId, status: 'PENDING_REVIEW' },
          });
        } else if (creativeId) {
          await tx.ad.create({
            data: { adSetId: existingAdSet.id, name: adName, status: 'PENDING_REVIEW', creativeId },
          });
        }
      }

      return tx.adCampaign.findUniqueOrThrow({ where: { id: campaignId }, select: selectAdCampaign });
    });

    try {
      if (await hasPendingCampaignReview(campaignId)) {
        // Still in first-time review — keep a single campaign package item.
        await enqueueAdEntityReview({
          entityType: 'CAMPAIGN',
          entityId: String(campaignId),
          campaignId,
          advertiserId: existing.advertiserId,
          summary: `Updated campaign "${name}" (ad set "${adSetName}", ad "${adName}")`,
        });
      } else {
        // Campaign already left first review — entity-level reviews for later changes.
        if (existingAdSet) {
          await enqueueAdEntityReview({
            entityType: 'AD_SET',
            entityId: existingAdSet.id,
            campaignId,
            advertiserId: existing.advertiserId,
            summary: `Updated ad set "${adSetName}" in campaign "${name}"`,
          });
        }
        if (existingAd) {
          await enqueueAdEntityReview({
            entityType: 'AD',
            entityId: existingAd.id,
            campaignId,
            advertiserId: existing.advertiserId,
            summary: `Updated ad "${adName}" in campaign "${name}"`,
          });
        }
      }
    } catch (reviewError) {
      console.error('[serverWriteAdCampaign] Failed to enqueue review:', reviewError);
    }

    return NextResponse.json<GetAdCampaign>(toGetAdCampaign(result, user.id));
  } catch (error) {
    if (error instanceof z.ZodError) {
      console.error('[serverWriteAdCampaign] Validation error:', error.issues);
      return NextResponse.json(
        { error: error.issues[0]?.message || 'Validation failed', issues: error.issues },
        { status: 422 },
      );
    }
    const message = error instanceof Error ? error.message : String(error);
    console.error('[serverWriteAdCampaign] Unknown error:', message, error);
    return NextResponse.json({ error: 'Error saving campaign.', detail: message }, { status: 500 });
  }
}
