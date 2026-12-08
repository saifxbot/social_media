'use client';

import { useEffect, useMemo, useRef, useState } from 'react';

function sameIds(a: readonly string[], b: readonly string[]) {
  return a.length === b.length && a.every((id, index) => id === b[index]);
}

export function useColumnVisibility(storageKey: string, columnIds: readonly string[]) {
  const [visibleColumns, setVisibleColumns] = useState<string[]>(() => [...columnIds]);
  const [hasLoadedPreference, setHasLoadedPreference] = useState(false);
  const columnIdsKey = columnIds.join('\0');
  const columnIdsRef = useRef(columnIds);
  columnIdsRef.current = columnIds;

  // Load saved prefs once per storage key / column set. Depend on a stable string key
  // so callers that pass inline `.map()` arrays don't trigger an infinite setState loop.
  useEffect(() => {
    const ids = columnIdsKey.split('\0').filter(Boolean);
    try {
      const savedColumns = JSON.parse(window.localStorage.getItem(storageKey) ?? 'null');

      if (Array.isArray(savedColumns)) {
        const next = ids.filter((columnId) => savedColumns.includes(columnId));
        setVisibleColumns((current) => (sameIds(current, next) ? current : next.length > 0 ? next : [...ids]));
      }
    } catch {
      // Ignore malformed local preferences and keep the default table layout.
    } finally {
      setHasLoadedPreference(true);
    }
  }, [columnIdsKey, storageKey]);

  useEffect(() => {
    if (!hasLoadedPreference) return;

    window.localStorage.setItem(storageKey, JSON.stringify(visibleColumns));
  }, [hasLoadedPreference, storageKey, visibleColumns]);

  const visibleColumnSet = useMemo(() => new Set(visibleColumns), [visibleColumns]);

  return {
    isColumnVisible: (columnId: string) => visibleColumnSet.has(columnId),
    toggleColumn: (columnId: string) => {
      const ids = columnIdsRef.current;
      setVisibleColumns((currentColumns) =>
        currentColumns.includes(columnId)
          ? currentColumns.filter((currentColumnId) => currentColumnId !== columnId)
          : ids.filter(
              (availableColumnId) => currentColumns.includes(availableColumnId) || availableColumnId === columnId,
            ),
      );
    },
    resetColumns: () => setVisibleColumns([...columnIdsRef.current]),
  };
}
