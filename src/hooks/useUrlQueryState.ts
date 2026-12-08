'use client';

import { usePathname, useRouter, useSearchParams } from 'next/navigation';
import { useCallback } from 'react';

type QueryUpdates = Record<string, string | null | undefined>;

export function useUrlQueryState() {
  const pathname = usePathname();
  const router = useRouter();
  const searchParams = useSearchParams();

  const updateQuery = useCallback(
    (updates: QueryUpdates) => {
      const nextParams = new URLSearchParams(searchParams.toString());
      let changed = false;

      for (const [key, value] of Object.entries(updates)) {
        const normalizedValue = value?.trim();

        if (!normalizedValue) {
          if (nextParams.has(key)) {
            nextParams.delete(key);
            changed = true;
          }
          continue;
        }

        if (nextParams.get(key) !== normalizedValue) {
          nextParams.set(key, normalizedValue);
          changed = true;
        }
      }

      if (!changed) return;

      const query = nextParams.toString();
      router.replace(query ? `${pathname}?${query}` : pathname, { scroll: false });
    },
    [pathname, router, searchParams],
  );

  return { searchParams, updateQuery };
}
