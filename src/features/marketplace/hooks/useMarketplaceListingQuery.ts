'use client';

import { UseQueryResult, useQuery } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

/**
 * `initialData` is optional because not every caller already has the listing: the detail
 * page renders one the server fetched, while the inbox only knows a listing id and has
 * to load it before it can open the offer or mark-sold dialog.
 *
 * The overloads keep that from costing the seeded callers anything — pass a listing and
 * `data` is still non-nullable, so the detail page does not have to null-check a value
 * it supplied itself.
 */
export function useMarketplaceListingQuery(
  listingId: number,
  initialData: GetMarketplaceListing,
): UseQueryResult<GetMarketplaceListing, Error> & { data: GetMarketplaceListing };
export function useMarketplaceListingQuery(listingId: number): UseQueryResult<GetMarketplaceListing, Error>;
export function useMarketplaceListingQuery(listingId: number, initialData?: GetMarketplaceListing) {
  return useQuery<GetMarketplaceListing>({
    queryKey: ['marketplace', listingId],
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}`);
      if (!res.ok) throw new Error('Failed to load listing.');
      return res.json();
    },
    initialData,
    staleTime: 30_000,
  });
}
