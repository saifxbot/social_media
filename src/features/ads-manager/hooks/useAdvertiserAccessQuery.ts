'use client';

import { useQuery } from '@tanstack/react-query';
import type { AdvertiserAccess } from '@/lib/ads/advertiserAccount';

/** The logged-in user's role/account for Ads Manager — OWNER, EDITOR, or VIEWER. */
export function useAdvertiserAccessQuery() {
  return useQuery<AdvertiserAccess | null>({
    queryKey: ['ads-manager', 'account', 'access'],
    queryFn: async () => {
      const res = await fetch('/api/ads-manager/account');
      if (!res.ok) return null;
      const json = await res.json();
      return json.access ?? null;
    },
  });
}
