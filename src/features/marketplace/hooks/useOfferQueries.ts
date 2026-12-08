'use client';

/**
 * Queries and mutations for the offer/counter-offer negotiation.
 *
 * Every mutation invalidates three things, because responding to an offer moves all of
 * them at once: the offer list it belongs to, the listing (accepting flips it to
 * RESERVED) and the viewer's deals (accepting creates one).
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { GetMarketplaceOffer } from '@/types/definitions';

export type OfferRole = 'buying' | 'selling';

export const offerKeys = {
  forListing: (listingId: number) => ['marketplace', listingId, 'offers'] as const,
  mine: (role: OfferRole) => ['marketplace', 'offers', role] as const,
};

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

/** Seller: every offer on the listing. Buyer: only their own. */
export function useListingOffersQuery(listingId: number, enabled = true) {
  return useQuery({
    queryKey: offerKeys.forListing(listingId),
    enabled,
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}/offers`);
      if (!res.ok) await readError(res, 'Failed to load offers.');
      return (await res.json()) as GetMarketplaceOffer[];
    },
  });
}

export function useMyOffersQuery(role: OfferRole) {
  return useQuery({
    queryKey: offerKeys.mine(role),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/offers?role=${role}`);
      if (!res.ok) await readError(res, 'Failed to load offers.');
      return (await res.json()) as GetMarketplaceOffer[];
    },
  });
}

function useOfferInvalidation(listingId?: number) {
  const qc = useQueryClient();

  return () => {
    if (listingId !== undefined) {
      qc.invalidateQueries({ queryKey: offerKeys.forListing(listingId) });
      qc.invalidateQueries({ queryKey: ['marketplace', listingId] });
    }
    qc.invalidateQueries({ queryKey: ['marketplace', 'offers'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'deals'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'my-listings'] });
  };
}

export function useCreateOfferMutation(listingId: number) {
  const invalidate = useOfferInvalidation(listingId);
  const t = useTranslations('marketplace');

  return useMutation({
    mutationFn: async ({ amount, message }: { amount: number; message?: string }) => {
      const res = await fetch(`/api/marketplace/${listingId}/offers`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ amount, message }),
      });
      if (!res.ok) await readError(res, t('failedToSendOffer'));
      return (await res.json()) as GetMarketplaceOffer;
    },
    onSuccess: invalidate,
  });
}

export type OfferAction = 'accept' | 'decline' | 'counter' | 'withdraw';

export function useRespondToOfferMutation(listingId?: number) {
  const invalidate = useOfferInvalidation(listingId);

  return useMutation({
    mutationFn: async ({
      offerId,
      action,
      counterAmount,
      message,
    }: {
      offerId: number;
      action: OfferAction;
      counterAmount?: number;
      message?: string;
    }) => {
      const res = await fetch(`/api/marketplace/offers/${offerId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action, counterAmount, message }),
      });
      if (!res.ok) await readError(res, 'Failed to respond to offer.');
      return (await res.json()) as GetMarketplaceOffer;
    },
    onSuccess: invalidate,
  });
}
