'use client';

import { useQuery } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';

export function useSavedListingsQuery() {
  return useQuery<GetMarketplaceListing[]>({
    queryKey: ['marketplace', 'saved'],
    queryFn: async () => {
      const res = await fetch('/api/marketplace/saved');
      if (!res.ok) throw new Error('Failed to load saved listings.');
      return res.json();
    },
    staleTime: 30_000,
  });
}
