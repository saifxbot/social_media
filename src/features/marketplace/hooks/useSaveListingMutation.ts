'use client';

import { InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

const browseQueryPredicate = {
  predicate: (query: { queryKey: readonly unknown[] }) =>
    query.queryKey[0] === 'marketplace' && query.queryKey[1] === 'browse',
};

function toggleInPage(listings: GetMarketplaceListing[], listingId: number) {
  return listings.map((listing) =>
    listing.id === listingId ? { ...listing, isSaved: !listing.isSaved } : listing,
  );
}

export function useSaveListingMutation(listingId: number) {
  const qc = useQueryClient();
  const queryKey = ['marketplace', listingId];

  return useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}/save`, { method: 'POST' });
      if (!res.ok) throw new Error('Failed to save listing.');
      return (await res.json()) as { isSaved: boolean };
    },
    onMutate: async () => {
      await qc.cancelQueries({ queryKey });
      await qc.cancelQueries(browseQueryPredicate);

      const previous = qc.getQueryData<GetMarketplaceListing>(queryKey);
      const previousBrowse = qc.getQueriesData<InfiniteData<GetMarketplaceListing[]>>(browseQueryPredicate);

      qc.setQueryData<GetMarketplaceListing>(queryKey, (old) => (old ? { ...old, isSaved: !old.isSaved } : old));

      qc.setQueriesData<InfiniteData<GetMarketplaceListing[]>>(browseQueryPredicate, (old) =>
        old
          ? { ...old, pages: old.pages.map((page) => toggleInPage(page, listingId)) }
          : old,
      );

      return { previous, previousBrowse };
    },
    onError: (_err, _vars, context) => {
      if (context?.previous) qc.setQueryData(queryKey, context.previous);
      context?.previousBrowse?.forEach(([key, data]) => qc.setQueryData(key, data));
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['marketplace', 'saved'] });
      qc.invalidateQueries(browseQueryPredicate);
    },
  });
}
