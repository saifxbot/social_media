import prisma from '@/lib/prisma/prisma';
import { resolveAudienceUserIds } from '@/lib/ads/audiences';
import { getAdSetSpendToday } from '@/lib/ads/billing';
import {
  getApprovedAccountWallet,
  isAdvertiserApprovedForServing,
} from '@/lib/ads/advertiserAccount';
import { passesDaypart, passesEvenPacing } from './auction';
import { EligibleAdCandidate, ViewerTargetingProfile } from './types';

function ageFromBirthDate(birthDate: Date | null | undefined): number | null {
  if (!birthDate) return null;
  const now = new Date();
  let age = now.getFullYear() - birthDate.getFullYear();
  const m = now.getMonth() - birthDate.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < birthDate.getDate())) age -= 1;
  return age >= 0 && age < 130 ? age : null;
}

export async function loadViewerTargetingProfile(userId: string): Promise<ViewerTargetingProfile | null> {
  const user = await prisma.user.findUnique({
    where: { id: userId },
    select: {
      id: true,
      birthDate: true,
      gender: true,
      address: true,
      UserSegment: { select: { preferredCategories: true } },
    },
  });
  if (!user) return null;
  return {
    userId: user.id,
    age: ageFromBirthDate(user.birthDate),
    gender: user.gender,
    address: user.address,
    interests: user.UserSegment?.preferredCategories ?? [],
  };
}

function matchesTargeting(
  viewer: ViewerTargetingProfile,
  targeting: EligibleAdCandidate['targeting'],
): boolean {
  if (!targeting) return true;

  if (targeting.ageMin != null || targeting.ageMax != null) {
    if (viewer.age == null) return true;
    if (targeting.ageMin != null && viewer.age < targeting.ageMin) return false;
    if (targeting.ageMax != null && viewer.age > targeting.ageMax) return false;
  }

  if (targeting.genders.length > 0) {
    if (viewer.gender == null) return true;
    if (!targeting.genders.includes(viewer.gender)) return false;
  }

  if (targeting.locations.length > 0) {
    const address = (viewer.address || '').toLowerCase();
    if (!address) return true;
    const hit = targeting.locations.some((loc) => address.includes(loc.trim().toLowerCase()));
    if (!hit) return false;
  }

  // Interests: if targeting specifies interests, viewer must match at least one
  // (or have unknown interests — allow rather than zero-serve new users).
  if (targeting.interests.length > 0) {
    if (viewer.interests.length === 0) return true;
    const viewerNorm = viewer.interests.map((i) => i.toLowerCase());
    const hit = targeting.interests.some((interest) => {
      const needle = interest.trim().toLowerCase();
      return viewerNorm.some((v) => v === needle || v.includes(needle) || needle.includes(v));
    });
    if (!hit) return false;
  }

  return true;
}

export async function findEligibleAds(viewer: ViewerTargetingProfile): Promise<EligibleAdCandidate[]> {
  const now = new Date();
  const dayAgo = new Date(now.getTime() - 24 * 60 * 60 * 1000);
  const relaxSchedule = process.env.NODE_ENV !== 'production';

  const ads = await prisma.ad.findMany({
    where: {
      status: 'ACTIVE',
      creativeId: { not: null },
      creative: { isActive: true },
      adSet: {
        status: 'ACTIVE',
        ...(relaxSchedule
          ? {}
          : {
              startDate: { lte: now },
              OR: [{ endDate: null }, { endDate: { gte: now } }],
            }),
        campaign: {
          status: 'ACTIVE',
        },
      },
    },
    select: {
      id: true,
      adSetId: true,
      creativeId: true,
      adSet: {
        select: {
          id: true,
          dailyBudget: true,
          currency: true,
          bidAmount: true,
          pacingType: true,
          daypartHours: true,
          startDate: true,
          endDate: true,
          targeting: {
            select: {
              ageMin: true,
              ageMax: true,
              genders: true,
              locations: true,
              interests: true,
              audienceIds: true,
            },
          },
          campaign: {
            select: {
              id: true,
              objective: true,
              budget: true,
              spent: true,
              currency: true,
              advertiserId: true,
            },
          },
        },
      },
      creative: {
        select: {
          id: true,
          type: true,
          headline: true,
          description: true,
          ctaText: true,
          ctaUrl: true,
          imageUrl: true,
          videoUrl: true,
          impressions: true,
          clicks: true,
          likes: true,
          conversions: true,
        },
      },
    },
    take: 100,
  });

  const creativeIds = ads.map((a) => a.creativeId!).filter(Boolean);
  const recentCounts =
    creativeIds.length === 0
      ? []
      : await prisma.adImpression.groupBy({
          by: ['creativeId'],
          where: {
            userId: viewer.userId,
            creativeId: { in: creativeIds },
            impressedAt: { gte: dayAgo },
          },
          _count: { _all: true },
        });
  const recentMap = new Map(recentCounts.map((r) => [r.creativeId, r._count._all]));

  const audienceIds = [
    ...new Set(ads.flatMap((a) => a.adSet.targeting?.audienceIds ?? []).filter(Boolean)),
  ];
  const audienceMembers = new Map<string, Set<string>>();
  await Promise.all(
    audienceIds.map(async (id) => {
      audienceMembers.set(id, await resolveAudienceUserIds(id, 5000));
    }),
  );

  const advertiserIds = [...new Set(ads.map((a) => a.adSet.campaign.advertiserId))];
  const approvedMap = new Map<string, boolean>();
  const walletMap = new Map<string, { balance: number; currency: string } | null>();
  await Promise.all(
    advertiserIds.map(async (id) => {
      approvedMap.set(id, await isAdvertiserApprovedForServing(id));
      walletMap.set(id, await getApprovedAccountWallet(id));
    }),
  );

  const adSetIds = [...new Set(ads.map((a) => a.adSetId))];
  const spendTodayMap = new Map<string, number>();
  await Promise.all(
    adSetIds.map(async (id) => {
      spendTodayMap.set(id, await getAdSetSpendToday(id));
    }),
  );

  const candidates: EligibleAdCandidate[] = [];

  for (const ad of ads) {
    const creative = ad.creative;
    const adSet = ad.adSet;
    const campaign = adSet.campaign;
    if (!creative || !ad.creativeId) continue;
    if (!creative.imageUrl && !creative.videoUrl) continue;
    if (!approvedMap.get(campaign.advertiserId)) continue;

    const wallet = walletMap.get(campaign.advertiserId);
    // Approved accounts with a wallet must have prepaid balance; legacy (null) soft-spend OK.
    if (wallet != null && wallet.balance <= 0) continue;
    // Budgets and wallet must share one currency (no FX conversion).
    if (
      wallet != null &&
      (campaign.currency.toUpperCase() !== wallet.currency.toUpperCase() ||
        adSet.currency.toUpperCase() !== wallet.currency.toUpperCase())
    ) {
      continue;
    }

    // budget <= 0 = no lifetime cap (daily budget still applies).
    if (campaign.budget > 0 && campaign.spent >= campaign.budget) continue;

    const spentToday = spendTodayMap.get(adSet.id) ?? 0;
    if (adSet.dailyBudget > 0 && spentToday >= adSet.dailyBudget) continue;

    if (!passesDaypart(adSet.daypartHours ?? [], now)) continue;
    if (
      !passesEvenPacing({
        pacingType: adSet.pacingType,
        spent: campaign.spent,
        budget: campaign.budget,
        dailyBudget: adSet.dailyBudget,
        startDate: adSet.startDate,
        endDate: adSet.endDate,
        now,
      })
    ) {
      continue;
    }

    const recent = recentMap.get(ad.creativeId) ?? 0;
    if (recent >= 20) continue;

    const targeting = adSet.targeting
      ? {
          ageMin: adSet.targeting.ageMin,
          ageMax: adSet.targeting.ageMax,
          genders: adSet.targeting.genders,
          locations: adSet.targeting.locations,
          interests: adSet.targeting.interests,
          audienceIds: adSet.targeting.audienceIds ?? [],
        }
      : null;

    if (!matchesTargeting(viewer, targeting)) continue;

    if (targeting && targeting.audienceIds.length > 0) {
      const inAudience = targeting.audienceIds.some((id) => audienceMembers.get(id)?.has(viewer.userId));
      if (!inAudience) continue;
    }

    candidates.push({
      adId: ad.id,
      adSetId: adSet.id,
      campaignId: campaign.id,
      creativeId: creative.id,
      objective: campaign.objective,
      dailyBudget: adSet.dailyBudget,
      currency: adSet.currency,
      spent: campaign.spent,
      budget: campaign.budget,
      bidAmount: adSet.bidAmount ?? 1,
      pacingType: adSet.pacingType,
      daypartHours: adSet.daypartHours ?? [],
      startDate: adSet.startDate,
      endDate: adSet.endDate,
      creativeType: creative.type,
      headline: creative.headline,
      description: creative.description,
      ctaText: creative.ctaText,
      ctaUrl: creative.ctaUrl,
      imageUrl: creative.imageUrl,
      videoUrl: creative.videoUrl,
      targeting,
      recentImpressionsForUser: recent,
      creativeImpressions: creative.impressions,
      creativeClicks: creative.clicks,
      creativeLikes: creative.likes,
      creativeConversions: creative.conversions,
    });
  }

  return candidates;
}
