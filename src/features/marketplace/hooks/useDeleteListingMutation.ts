'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { useToast } from '@/hooks/useToast';

export function useDeleteListingMutation() {
  const qc = useQueryClient();
  const { notifyError } = useErrorNotifier();
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async (listingId: number) => {
      const res = await fetch(`/api/marketplace/${listingId}`, { method: 'DELETE' });
      if (!res.ok) throw new Error('Failed to delete listing.');
      return (await res.json()) as { id: number };
    },
    onSuccess: ({ id }) => {
      qc.removeQueries({ queryKey: ['marketplace', id] });
      qc.invalidateQueries({ queryKey: ['marketplace', 'browse'] });
      qc.invalidateQueries({ queryKey: ['marketplace', 'my-listings'] });
      showToast({ title: 'Listing deleted', type: 'success' });
    },
    onError: (err) => notifyError(err, 'Error Deleting Listing'),
  });
}
