'use client';

/**
 * Queries and mutations for concluded deals — the cash-on-meetup record that gates
 * reviewing the other party.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { GetMarketplaceDeal } from '@/types/definitions';
import type { InterestedBuyer } from '@/app/api/marketplace/[id]/interested/route';

export type DealRole = 'buying' | 'selling';

export const dealKeys = {
  mine: (role: DealRole) => ['marketplace', 'deals', role] as const,
  interested: (listingId: number) => ['marketplace', listingId, 'interested'] as const,
};

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

export function useDealsQuery(role: DealRole) {
  return useQuery({
    queryKey: dealKeys.mine(role),
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/deals?role=${role}`);
      if (!res.ok) await readError(res, 'Failed to load deals.');
      return (await res.json()) as GetMarketplaceDeal[];
    },
  });
}

/** The candidate buyers the seller picks from when closing a sale. Seller-only. */
export function useInterestedBuyersQuery(listingId: number, enabled: boolean) {
  return useQuery({
    queryKey: dealKeys.interested(listingId),
    enabled,
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}/interested`);
      if (!res.ok) await readError(res, 'Failed to load interested buyers.');
      return (await res.json()) as InterestedBuyer[];
    },
  });
}

function useDealInvalidation(listingId?: number) {
  const qc = useQueryClient();

  return () => {
    if (listingId !== undefined) {
      qc.invalidateQueries({ queryKey: ['marketplace', listingId] });
    }
    qc.invalidateQueries({ queryKey: ['marketplace', 'deals'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'offers'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'my-listings'] });
    qc.invalidateQueries({ queryKey: ['marketplace', 'feed'] });
  };
}

/** Closes the sale: names the buyer, records the cash price, marks the listing sold. */
export function useCompleteSaleMutation(listingId: number) {
  const invalidate = useDealInvalidation(listingId);
  const t = useTranslations('marketplace');

  return useMutation({
    mutationFn: async ({
      buyerId,
      agreedPrice,
      meetupNote,
    }: {
      buyerId: string;
      agreedPrice?: number;
      meetupNote?: string;
    }) => {
      const res = await fetch(`/api/marketplace/${listingId}/sold`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ buyerId, agreedPrice, meetupNote }),
      });
      if (!res.ok) await readError(res, t('failedToCloseSale'));
      return (await res.json()) as GetMarketplaceDeal;
    },
    onSuccess: invalidate,
  });
}

/** Cancels a reservation when the meetup falls through, putting the listing back up. */
export function useCancelDealMutation(listingId?: number) {
  const invalidate = useDealInvalidation(listingId);

  return useMutation({
    mutationFn: async (dealId: number) => {
      const res = await fetch(`/api/marketplace/deals/${dealId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'cancel' }),
      });
      if (!res.ok) await readError(res, 'Failed to cancel the deal.');
      return (await res.json()) as GetMarketplaceDeal;
    },
    onSuccess: invalidate,
  });
}

export function useSubmitReviewMutation() {
  const qc = useQueryClient();
  const t = useTranslations('marketplace');

  return useMutation({
    mutationFn: async ({ dealId, stars, comment }: { dealId: number; stars: number; comment?: string }) => {
      const res = await fetch(`/api/marketplace/deals/${dealId}/review`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ stars, comment }),
      });
      if (!res.ok) await readError(res, t('failedToSaveReview'));
      return res.json();
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['marketplace', 'deals'] });
      qc.invalidateQueries({ queryKey: ['marketplace', 'seller'] });
    },
  });
}
