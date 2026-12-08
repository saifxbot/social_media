'use client';

import { useEffect, useRef } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

/**
 * Records one view per listing per mount. The server dedupes by (listing, user), so the
 * count only ever moves the first time a given person opens the listing.
 */
export function useTrackListingView(listingId: number) {
  const qc = useQueryClient();
  const trackedRef = useRef<number | null>(null);

  useEffect(() => {
    if (trackedRef.current === listingId) return;
    trackedRef.current = listingId;

    let cancelled = false;

    (async () => {
      try {
        const res = await fetch(`/api/marketplace/${listingId}/view`, { method: 'POST' });
        if (!res.ok || cancelled) return;

        const { viewCount } = (await res.json()) as { viewCount: number };
        qc.setQueryData<GetMarketplaceListing>(['marketplace', listingId], (old) =>
          old ? { ...old, viewCount } : old,
        );
      } catch {
        // A missed view count is not worth surfacing to the user.
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [listingId, qc]);
}
