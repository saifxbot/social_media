'use client';

/**
 * The listings behind the map view.
 *
 * Deliberately not `useMarketplaceFeed`: the grid pages twelve at a time because the
 * user scrolls it, whereas a map is judged on how much of the area it covers at once.
 * This asks for a single page at the API's ceiling instead, and the caller is told how
 * many of the results had no coordinates so the shortfall can be stated rather than
 * silently swallowed.
 */
import { useQuery } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';
import { MarketplaceBrowseFilters, buildBrowseSearchParams, needsCoords } from '../browseFilters';
import type { MappableListing } from '@/components/marketplace/map/MarketplaceMapCanvas';

/** The API's own MAX_LIMIT — asking for more just gets clamped. */
const MAP_PAGE_SIZE = 48;

function isMappable(listing: GetMarketplaceListing): listing is MappableListing {
  return listing.latitude !== null && listing.longitude !== null;
}

export function useMarketplaceMapQuery(filters: MarketplaceBrowseFilters) {
  const waitingForCoords = needsCoords(filters) && !filters.coords;

  const query = useQuery({
    queryKey: ['marketplace', 'map', filters],
    enabled: !waitingForCoords,
    staleTime: 60_000,
    retry: false,
    refetchOnWindowFocus: false,
    queryFn: async () => {
      const params = buildBrowseSearchParams(filters, MAP_PAGE_SIZE, 0);
      const res = await fetch(`/api/marketplace?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load marketplace listings.');

      const listings = (await res.json()) as GetMarketplaceListing[];
      const mappable = listings.filter(isMappable);

      return { mappable, unmappable: listings.length - mappable.length };
    },
  });

  return { ...query, waitingForCoords };
}
