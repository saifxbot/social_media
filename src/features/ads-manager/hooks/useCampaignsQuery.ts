'use client';

import { useQuery } from '@tanstack/react-query';
import { GetAdCampaign } from '@/types/definitions';

export function useCampaignsQuery() {
  return useQuery<GetAdCampaign[]>({
    queryKey: ['ads-manager', 'campaigns'],
    queryFn: async () => {
      const res = await fetch('/api/ads-manager/campaigns');
      if (!res.ok) throw new Error('Failed to load your campaigns.');
      return res.json();
    },
    staleTime: 30_000,
  });
}
