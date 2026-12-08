'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GetAdCampaign } from '@/types/definitions';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { useToast } from '@/hooks/useToast';

export function useToggleCampaignStatusMutation() {
  const qc = useQueryClient();
  const { notifyError } = useErrorNotifier();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async ({ campaignId, status }: { campaignId: number; status: 'ACTIVE' | 'PAUSED' }) => {
      const res = await fetch(`/api/ads-manager/campaigns/${campaignId}/status`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ status }),
      });
      if (!res.ok) {
        const json = await res.json().catch(() => ({}));
        throw new Error(json.error || 'Failed to update campaign status.');
      }
      return (await res.json()) as GetAdCampaign;
    },
    onSuccess: (campaign, variables) => {
      qc.setQueryData(['ads-manager', 'campaigns', campaign.id], campaign);
      qc.invalidateQueries({ queryKey: ['ads-manager', 'campaigns'] });
      showToast({
        title: variables.status === 'ACTIVE' ? 'Campaign activated' : 'Campaign deactivated',
        type: 'success',
      });
    },
    onError: (err) => notifyError(err, 'Error Updating Delivery'),
  });
}
