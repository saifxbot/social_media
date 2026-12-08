'use client';

import { useQuery } from '@tanstack/react-query';
import { GetAdCampaign } from '@/types/definitions';

export function useCampaignQuery(campaignId: number | undefined) {
  const enabled = typeof campaignId === 'number' && Number.isFinite(campaignId) && campaignId > 0;

  return useQuery<GetAdCampaign>({
    queryKey: ['ads-manager', 'campaigns', campaignId],
    queryFn: async () => {
      const res = await fetch(`/api/ads-manager/campaigns/${campaignId}`);
      if (!res.ok) throw new Error('Failed to load this campaign.');
      return res.json();
    },
    enabled,
  });
}
