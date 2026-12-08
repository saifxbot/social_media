'use client';

import { InfiniteData, QueryKey, useInfiniteQuery, useQueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';
import { GetMarketplaceListing } from '@/types/definitions';
import { MarketplaceBrowseFilters, buildBrowseSearchParams, needsCoords } from '@/features/marketplace/browseFilters';

const MARKETPLACE_PAGE_SIZE = 12;

export function useMarketplaceFeed(filters: MarketplaceBrowseFilters) {
  const qc = useQueryClient();

  // Distance sorting and the radius filter are meaningless until the browser hands us
  // coordinates — hold the query rather than showing a page sorted by something else.
  const waitingForCoords = needsCoords(filters) && !filters.coords;

  const queryKey = useMemo(() => ['marketplace', 'browse', filters], [filters]);

  const query = useInfiniteQuery<
    GetMarketplaceListing[],
    Error,
    InfiniteData<GetMarketplaceListing[]>,
    QueryKey,
    number
  >({
    queryKey,
    enabled: !waitingForCoords,
    initialPageParam: 0,
    queryFn: async ({ pageParam: offset }) => {
      const params = buildBrowseSearchParams(filters, MARKETPLACE_PAGE_SIZE, offset);

      const res = await fetch(`/api/marketplace?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to load marketplace listings.');
      const listings = (await res.json()) as GetMarketplaceListing[];

      listings.forEach((listing) => qc.setQueryData(['marketplace', listing.id], listing));
      return listings;
    },
    // Offset pagination — a short page means we have reached the end.
    getNextPageParam: (lastPage, allPages) =>
      lastPage.length < MARKETPLACE_PAGE_SIZE ? undefined : allPages.length * MARKETPLACE_PAGE_SIZE,
    refetchOnWindowFocus: false,
    staleTime: 60_000,
    retry: false,
  });

  return { ...query, waitingForCoords };
}
