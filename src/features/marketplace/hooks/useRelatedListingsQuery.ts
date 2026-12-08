'use client';

import { useQuery } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

export interface RelatedListings {
  similar: GetMarketplaceListing[];
  fromSeller: GetMarketplaceListing[];
}

export function useRelatedListingsQuery(listingId: number) {
  return useQuery<RelatedListings>({
    queryKey: ['marketplace', listingId, 'related'],
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}/related`);
      if (!res.ok) throw new Error('Failed to load related listings.');
      return res.json();
    },
    staleTime: 5 * 60_000,
    retry: false,
  });
}
