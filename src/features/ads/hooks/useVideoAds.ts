'use client';

import { useQuery } from '@tanstack/react-query';
import type { FeedServedAd } from '@/features/ads/hooks/useFeedAds';

async function fetchVideoAds(limit: number): Promise<FeedServedAd[]> {
  const res = await fetch(`/api/ads/serve?placement=videos&limit=${limit}`);
  if (!res.ok) return [];
  const json = (await res.json()) as { ads?: FeedServedAd[] };
  return json.ads ?? [];
}

/** Pre-roll / in-stream ads for the watch player (YouTube-style). */
export function useVideoAds(enabled: boolean) {
  return useQuery({
    queryKey: ['ads', 'serve', 'videos'],
    queryFn: () => fetchVideoAds(4),
    enabled,
    staleTime: 60_000,
    refetchOnWindowFocus: false,
  });
}

/** Pick one ad for a given content video id (stable within the ads array). */
export function pickVideoAd(
  ads: FeedServedAd[] | undefined,
  contentKey: string | number,
): FeedServedAd | null {
  if (!ads?.length) return null;
  const key = String(contentKey);
  let hash = 0;
  for (let i = 0; i < key.length; i++) hash = (hash * 31 + key.charCodeAt(i)) >>> 0;
  return ads[hash % ads.length] ?? null;
}
