'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { useToast } from '@/hooks/useToast';

export function useDeleteCampaignMutation() {
  const qc = useQueryClient();
  const { notifyError } = useErrorNotifier();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async (campaignId: number) => {
      const res = await fetch(`/api/ads-manager/campaigns/${campaignId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete campaign.');
      return (await res.json()) as { id: number };
    },
    onSuccess: ({ id }) => {
      qc.removeQueries({ queryKey: ['ads-manager', 'campaigns', id] });
      qc.invalidateQueries({ queryKey: ['ads-manager', 'campaigns'] });
      showToast({ title: 'Campaign deleted', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Deleting Campaign'),
  });
}
