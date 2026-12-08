/**
 * Use this function to convert the result of a `selectAdCampaign` prisma query
 * into the nested <GetAdCampaign> type.
 */
import { FindAdCampaignResult, GetAdCampaign } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';

function mapAd(ad: FindAdCampaignResult['adSets'][number]['ads'][number]) {
  const creative = ad.creative;
  return {
    id: ad.id,
    name: ad.name,
    status: ad.status,
    createdAt: ad.createdAt,
    updatedAt: ad.updatedAt,
    creativeType: creative?.type ?? null,
    headline: creative?.headline ?? null,
    description: creative?.description ?? null,
    ctaText: creative?.ctaText ?? null,
    ctaUrl: creative?.ctaUrl ?? null,
    mediaUrl: creative ? fileNameToUrl(creative.imageUrl || creative.videoUrl) : null,
  };
}

export function toGetAdCampaign(findResult: FindAdCampaignResult, viewerId: string | undefined): GetAdCampaign {
  const { adSets, advertiserId, ...rest } = findResult;
  const firstAdSet = adSets[0];
  const firstAd = firstAdSet?.ads[0];
  const firstCreative = firstAd?.creative;

  const mappedAdSets = adSets.map((adSet) => ({
    id: adSet.id,
    name: adSet.name,
    dailyBudget: adSet.dailyBudget,
    currency: adSet.currency,
    bidAmount: adSet.bidAmount,
    pacingType: adSet.pacingType,
    daypartHours: adSet.daypartHours,
    startDate: adSet.startDate,
    endDate: adSet.endDate,
    status: adSet.status,
    createdAt: adSet.createdAt,
    updatedAt: adSet.updatedAt,
    targeting: adSet.targeting,
    ads: adSet.ads.map(mapAd),
  }));

  return {
    ...rest,
    isOwner: viewerId === advertiserId,
    adSets: mappedAdSets,
    adSet: firstAdSet
      ? {
          id: firstAdSet.id,
          name: firstAdSet.name,
          dailyBudget: firstAdSet.dailyBudget,
          currency: firstAdSet.currency,
          bidAmount: firstAdSet.bidAmount,
          pacingType: firstAdSet.pacingType,
          daypartHours: firstAdSet.daypartHours,
          startDate: firstAdSet.startDate,
          endDate: firstAdSet.endDate,
          status: firstAdSet.status,
          targeting: firstAdSet.targeting,
        }
      : null,
    ad: firstAd
      ? {
          id: firstAd.id,
          name: firstAd.name,
          status: firstAd.status,
          creativeType: firstCreative?.type ?? null,
          headline: firstCreative?.headline ?? null,
          description: firstCreative?.description ?? null,
          ctaText: firstCreative?.ctaText ?? null,
          ctaUrl: firstCreative?.ctaUrl ?? null,
          mediaUrl: firstCreative ? fileNameToUrl(firstCreative.imageUrl || firstCreative.videoUrl) : null,
        }
      : null,
  };
}
