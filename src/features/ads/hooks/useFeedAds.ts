'use client';

import { useQuery } from '@tanstack/react-query';

/** Client-safe shape returned by GET /api/ads/serve */
export type FeedServedAd = {
  adId: string;
  adSetId: string;
  campaignId: number;
  creativeId: number;
  objective: string;
  creativeType: string;
  headline: string;
  description: string | null;
  ctaText: string;
  ctaUrl: string;
  mediaUrl: string | null;
  advertiserId: string | null;
  advertiserName: string | null;
  advertiserUsername: string | null;
  advertiserProfilePhoto: string | null;
  commentCount: number;
  score: number;
  clearingPrice?: number;
  clickToken?: string;
};

async function fetchFeedAds(placement: string, limit: number): Promise<FeedServedAd[]> {
  const res = await fetch(`/api/ads/serve?placement=${placement}&limit=${limit}`);
  if (!res.ok) return [];
  const json = (await res.json()) as { ads?: FeedServedAd[] };
  return json.ads ?? [];
}

/** Loads a small ranked queue of sponsored ads for interleaving into the home feed. */
export function useFeedAds(enabled: boolean) {
  return useQuery({
    queryKey: ['ads', 'serve', 'feed'],
    queryFn: () => fetchFeedAds('feed', 8),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/** Sidebar sponsored strip — same inventory, fewer slots. */
export function useSidebarAds(enabled: boolean) {
  return useQuery({
    queryKey: ['ads', 'serve', 'sidebar'],
    queryFn: () => fetchFeedAds('sidebar', 6),
    enabled,
    staleTime: 30_000,
    refetchOnWindowFocus: true,
  });
}

/** Show first ad near the top, then every 3 posts. */
export function pickFeedAd(ads: FeedServedAd[] | undefined, globalIndex: number): FeedServedAd | null {
  if (!ads?.length) return null;
  if (globalIndex === 0) return ads[0] ?? null;
  if (globalIndex % 3 !== 0) return null;
  const slot = Math.floor(globalIndex / 3);
  return ads[slot % ads.length] ?? null;
}
