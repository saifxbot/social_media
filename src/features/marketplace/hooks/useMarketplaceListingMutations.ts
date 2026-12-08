'use client';

import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GetMarketplaceListing } from '@/types/definitions';
import { useToast } from '@/hooks/useToast';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { ListingFormValues } from '@/components/marketplace/createListingForm';

export function useMarketplaceListingMutations({ onSuccess }: { onSuccess?: () => void } = {}) {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const generateFormData = async (values: ListingFormValues): Promise<FormData> => {
    const formData = new FormData();
    formData.append('title', values.title);
    if (values.description) formData.append('description', values.description);
    formData.append('price', String(values.price));
    formData.append('currency', values.currency);
    formData.append('category', values.category);
    // Always sent so clearing the subcategory on edit clears it server-side too.
    formData.append('subcategory', values.subcategory);
    formData.append('condition', values.condition);
    formData.append('quantity', String(values.quantity));
    formData.append('isNegotiable', String(values.isNegotiable));
    formData.append('isDraft', String(values.isDraft));
    // Category-specific fields travel as one JSON blob; the server drops any key the
    // chosen category does not define.
    formData.append('attributes', JSON.stringify(values.attributes));
    if (values.location) formData.append('location', values.location);
    // Always sent, so clearing the pinned location on edit also clears it server-side.
    formData.append('latitude', values.latitude === null ? '' : String(values.latitude));
    formData.append('longitude', values.longitude === null ? '' : String(values.longitude));

    const filesPromises = values.images.map(async (url) => {
      if (url.startsWith('blob:')) {
        const file = await fetch(url).then((r) => r.blob());
        formData.append('files', file, (file as any).name);
      } else {
        formData.append('files', url);
      }
    });
    await Promise.all(filesPromises);

    return formData;
  };

  const invalidateLists = () => {
    qc.invalidateQueries({ queryKey: ['marketplace', 'browse'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'my-listings'] });
  };

  const createListingMutation = useMutation({
    mutationFn: async (values: ListingFormValues) => {
      const res = await fetch('/api/marketplace', {
        method: 'POST',
        body: await generateFormData(values),
      });
      if (!res.ok) throw new Error(res.statusText || 'Failed to create listing.');
      return (await res.json()) as GetMarketplaceListing;
    },
    onSuccess: (listing) => {
      qc.setQueryData(['marketplace', listing.id], listing);
      invalidateLists();
      showToast({ title: 'Listing posted', type: 'success' });
      onSuccess?.();
    },
    onError: (err) => {
      notifyError(err, 'Error Creating Listing');
    },
  });

  const updateListingMutation = useMutation({
    mutationFn: async ({ listingId, values }: { listingId: number; values: ListingFormValues }) => {
      const res = await fetch(`/api/marketplace/${listingId}`, {
        method: 'PATCH',
        body: await generateFormData(values),
      });
      if (!res.ok) throw new Error(res.statusText || 'Failed to update listing.');
      return (await res.json()) as GetMarketplaceListing;
    },
    onSuccess: (listing) => {
      qc.setQueryData(['marketplace', listing.id], listing);
      invalidateLists();
      showToast({ title: 'Listing updated', type: 'success' });
      onSuccess?.();
    },
    onError: (err) => {
      notifyError(err, 'Error Updating Listing');
    },
  });

  return { createListingMutation, updateListingMutation };
}
