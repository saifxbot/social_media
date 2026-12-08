'use client';

/** Seller-side listing upkeep: performance insights, renewing, and reporting abuse. */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { ReportReason } from '@prisma/client';
import { useTranslations } from 'next-intl';
import { GetMarketplaceListing } from '@/types/definitions';
import type { ListingInsights } from '@/app/api/marketplace/[id]/insights/route';

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

/** Owner-only. Pass `enabled: false` for listings the viewer does not own. */
export function useListingInsightsQuery(listingId: number, enabled: boolean) {
  return useQuery({
    queryKey: ['marketplace', listingId, 'insights'],
    enabled,
    queryFn: async () => {
      const res = await fetch(`/api/marketplace/${listingId}/insights`);
      if (!res.ok) await readError(res, 'Failed to load insights.');
      return (await res.json()) as ListingInsights;
    },
  });
}

/** Resets the expiry window — also how a SOLD listing gets relisted. */
export function useRenewListingMutation() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: async (listingId: number) => {
      const res = await fetch(`/api/marketplace/${listingId}/renew`, { method: 'POST' });
      if (!res.ok) await readError(res, 'Failed to renew listing.');
      return (await res.json()) as GetMarketplaceListing;
    },
    onSuccess: (listing) => {
      qc.invalidateQueries({ queryKey: ['marketplace', listing.id] });
      qc.invalidateQueries({ queryKey: ['marketplace', 'my-listings'] });
      qc.invalidateQueries({ queryKey: ['marketplace', 'feed'] });
    },
  });
}

export function useReportListingMutation(listingId: number) {
  const t = useTranslations('marketplace');

  return useMutation({
    mutationFn: async ({ reason, description }: { reason: ReportReason; description?: string }) => {
      const res = await fetch(`/api/marketplace/${listingId}/report`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ reason, description }),
      });
      if (!res.ok) await readError(res, t('failedToSubmitReport'));
      return res.json();
    },
  });
}
