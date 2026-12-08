import prisma from '@/lib/prisma/prisma';
import { fileNameToUrl } from '@/lib/storage/fileNameToUrl';
import { appendClickTokenToUrl, createClickToken } from '@/lib/ads/conversions';
import { findEligibleAds, loadViewerTargetingProfile } from './eligibility';
import { rankCandidates } from './ranker';
import { runSecondPriceAuction } from './auction';
import { AdPlacement, EligibleAdCandidate, ServedAd } from './types';

async function loadHiddenAdIds(userId: string): Promise<Set<string>> {
  try {
    const hiddenAds = await prisma.adHide.findMany({
      where: { userId },
      select: { adId: true },
    });
    return new Set(hiddenAds.map((h) => h.adId));
  } catch (err) {
    console.error('[serveAdsForUser] adHide lookup failed', err);
    return new Set();
  }
}

async function loadCommentCounts(adIds: string[]): Promise<Map<string, number>> {
  if (adIds.length === 0) return new Map();
  try {
    const commentCounts = await prisma.adComment.groupBy({
      by: ['adId'],
      where: { adId: { in: adIds } },
      _count: { _all: true },
    });
    return new Map(commentCounts.map((row) => [row.adId, row._count._all]));
  } catch (err) {
    console.error('[serveAdsForUser] adComment count failed', err);
    return new Map();
  }
}

/** Prefer video creatives for in-stream / watch placements. */
function forPlacement(candidates: EligibleAdCandidate[], placement: AdPlacement): EligibleAdCandidate[] {
  if (placement !== 'videos') return candidates;
  const videos = candidates.filter((c) => c.creativeType === 'VIDEO_AD' && Boolean(c.videoUrl));
  return videos.length > 0 ? videos : candidates;
}

export async function serveAdsForUser(params: {
  userId: string;
  placement?: AdPlacement;
  limit?: number;
}): Promise<ServedAd[]> {
  const { userId, placement = 'feed', limit = 5 } = params;
  const viewer = await loadViewerTargetingProfile(userId);
  if (!viewer) return [];

  const [eligible, hiddenIds] = await Promise.all([
    findEligibleAds(viewer),
    loadHiddenAdIds(userId),
  ]);
  const visible = forPlacement(
    eligible.filter((c) => !hiddenIds.has(c.adId)),
    placement,
  );
  if (visible.length === 0) return [];

  // Relevance scoring first, then auction among top relevant set.
  const scored = rankCandidates(visible, Math.max(limit * 3, 15));
  const winners = runSecondPriceAuction(scored, limit);

  const campaignIds = [...new Set(winners.map((r) => r.candidate.campaignId))];
  const adIds = winners.map((r) => r.candidate.adId);

  const [advertisers, commentCountMap] = await Promise.all([
    prisma.adCampaign.findMany({
      where: { id: { in: campaignIds } },
      select: {
        id: true,
        advertiserId: true,
        advertiser: { select: { name: true, username: true, profilePhoto: true } },
      },
    }),
    loadCommentCounts(adIds),
  ]);

  const advertiserMap = new Map(
    advertisers.map((c) => [
      c.id,
      {
        id: c.advertiserId,
        name: c.advertiser.name || c.advertiser.username || null,
        username: c.advertiser.username,
        profilePhoto: fileNameToUrl(c.advertiser.profilePhoto),
      },
    ]),
  );

  return winners.map(({ candidate: c, score, clearingPrice }) => {
    const clickToken = createClickToken();
    const advertiser = advertiserMap.get(c.campaignId);
    return {
      adId: c.adId,
      adSetId: c.adSetId,
      campaignId: c.campaignId,
      creativeId: c.creativeId,
      objective: c.objective,
      creativeType: c.creativeType,
      headline: c.headline,
      description: c.description,
      ctaText: c.ctaText,
      ctaUrl: appendClickTokenToUrl(c.ctaUrl, clickToken),
      mediaUrl: fileNameToUrl(c.imageUrl || c.videoUrl),
      advertiserId: advertiser?.id ?? null,
      advertiserName: advertiser?.name ?? null,
      advertiserUsername: advertiser?.username ?? null,
      advertiserProfilePhoto: advertiser?.profilePhoto ?? null,
      commentCount: commentCountMap.get(c.adId) ?? 0,
      score,
      clearingPrice,
      clickToken,
    };
  });
}
