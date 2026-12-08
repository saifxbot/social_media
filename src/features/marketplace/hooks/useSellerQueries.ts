'use client';

/** Reputation, reviews and listings for a seller's Marketplace storefront. */
import { useQuery } from '@tanstack/react-query';
import { MarketplaceReviewRole } from '@prisma/client';
import { GetMarketplaceListing, GetMarketplaceReview, GetMarketplaceSellerProfile } from '@/types/definitions';

export const sellerKeys = {
  profile: (username: string) => ['marketplace', 'seller', username] as const,
  reviews: (username: string, role: MarketplaceReviewRole) =>
    ['marketplace', 'seller', username, 'reviews', role] as const,
  listings: (username: string, status: 'active' | 'sold') =>
    ['marketplace', 'seller', username, 'listings', status] as const,
};

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

export function useSellerProfileQuery(username: string) {
  return useQuery({
    queryKey: sellerKeys.profile(username),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/sellers/${username}`);
      if (!res.ok) await readError(res, 'Failed to load seller.');
      return (await res.json()) as GetMarketplaceSellerProfile;
    },
  });
}

export function useSellerReviewsQuery(username: string, role: MarketplaceReviewRole = 'AS_SELLER') {
  return useQuery({
    queryKey: sellerKeys.reviews(username, role),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/sellers/${username}/reviews?role=${role}`);
      if (!res.ok) await readError(res, 'Failed to load reviews.');
      return (await res.json()) as GetMarketplaceReview[];
    },
  });
}

export function useSellerListingsQuery(username: string, status: 'active' | 'sold' = 'active') {
  return useQuery({
    queryKey: sellerKeys.listings(username, status),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/sellers/${username}/listings?status=${status}`);
      if (!res.ok) await readError(res, 'Failed to load listings.');
      return (await res.json()) as GetMarketplaceListing[];
    },
  });
}
