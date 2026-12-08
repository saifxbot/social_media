'use client';

import { useEffect, useState } from 'react';

type SortDirection = 'asc' | 'desc';

interface UseLocalSortPreferenceOptions<T extends string> {
  storageKey: string;
  sortKey: T;
  sortDirection: SortDirection;
  setSortKey: (sortKey: T) => void;
  setSortDirection: (sortDirection: SortDirection) => void;
  hasUrlPreference: boolean;
  isValidSortKey: (sortKey: string) => sortKey is T;
}

export function useLocalSortPreference<T extends string>({
  storageKey,
  sortKey,
  sortDirection,
  setSortKey,
  setSortDirection,
  hasUrlPreference,
  isValidSortKey,
}: UseLocalSortPreferenceOptions<T>) {
  const [hasLoadedPreference, setHasLoadedPreference] = useState(false);

  useEffect(() => {
    if (hasLoadedPreference) return;

    if (!hasUrlPreference) {
      try {
        const savedPreference = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');

        if (isValidSortKey(savedPreference?.sortKey)) {
          setSortKey(savedPreference.sortKey);
        }

        if (savedPreference?.sortDirection === 'asc' || savedPreference?.sortDirection === 'desc') {
          setSortDirection(savedPreference.sortDirection);
        }
      } catch {
        // Ignore malformed local preferences and keep the default sort.
      }
    }

    setHasLoadedPreference(true);
  }, [hasLoadedPreference, hasUrlPreference, isValidSortKey, setSortDirection, setSortKey, storageKey]);

  useEffect(() => {
    if (!hasLoadedPreference) return;

    window.localStorage.setItem(storageKey, JSON.stringify({ sortKey, sortDirection }));
  }, [hasLoadedPreference, sortDirection, sortKey, storageKey]);
}
