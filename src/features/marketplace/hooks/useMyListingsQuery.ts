'use client';

import { useQuery } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

export function useMyListingsQuery() {
  return useQuery<GetMarketplaceListing[]>({
    queryKey: ['marketplace', 'my-listings'],
    queryFn: async () => {
      const res = await fetch('/api/marketplace/my-listings');
      if (!res.ok) throw new Error('Failed to load your listings.');
      return res.json();
    },
    staleTime: 30_000,
  });
}
