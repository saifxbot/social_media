'use client';

/**
 * Queries and mutations for saved searches.
 *
 * Every mutation invalidates the one list, because that response carries the per-search
 * new-match counts as well as the rows themselves — a rename or a mute changes what the
 * rail badge should say.
 */
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { GetMarketplaceSavedSearch } from '@/types/definitions';

export const savedSearchKeys = {
  all: ['marketplace', 'saved-searches'] as const,
};

async function readError(res: Response, fallback: string): Promise<never> {
  const body = await res.json().catch(() => null);
  throw new Error(body?.error ?? fallback);
}

export function useSavedSearchesQuery() {
  return useQuery({
    queryKey: savedSearchKeys.all,
    queryFn: async () => {
      const res = await fetch('/api/marketplace/saved-searches');
      if (!res.ok) await readError(res, 'Failed to load saved searches.');
      return (await res.json()) as GetMarketplaceSavedSearch[];
    },
    staleTime: 60_000,
  });
}

function useSavedSearchInvalidation() {
  const qc = useQueryClient();
  return () => qc.invalidateQueries({ queryKey: savedSearchKeys.all });
}

export function useCreateSavedSearchMutation() {
  const invalidate = useSavedSearchInvalidation();

  return useMutation({
    mutationFn: async (body: { name?: string; queryString: string; notify?: boolean }) => {
      const res = await fetch('/api/marketplace/saved-searches', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) await readError(res, 'Failed to save this search.');
      return (await res.json()) as GetMarketplaceSavedSearch;
    },
    onSuccess: invalidate,
  });
}

export function useUpdateSavedSearchMutation() {
  const invalidate = useSavedSearchInvalidation();

  return useMutation({
    mutationFn: async ({ id, ...body }: { id: number; name?: string; notify?: boolean }) => {
      const res = await fetch(`/api/marketplace/saved-searches/${id}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      });
      if (!res.ok) await readError(res, 'Failed to update this search.');
      return (await res.json()) as GetMarketplaceSavedSearch;
    },
    onSuccess: invalidate,
  });
}

export function useDeleteSavedSearchMutation() {
  const invalidate = useSavedSearchInvalidation();

  return useMutation({
    mutationFn: async (id: number) => {
      const res = await fetch(`/api/marketplace/saved-searches/${id}`, { method: 'DELETE' });
      if (!res.ok) await readError(res, 'Failed to delete this search.');
      return id;
    },
    onSuccess: invalidate,
  });
}

/**
 * Moves the search's "last opened" watermark so its new-match badge clears. Fired when
 * the user opens a saved search; failure is silent because a stale badge is not worth
 * interrupting navigation over.
 */
export function useMarkSavedSearchOpenedMutation() {
  const invalidate = useSavedSearchInvalidation();

  return useMutation({
    mutationFn: async (id: number) => {
      await fetch(`/api/marketplace/saved-searches/${id}`, { method: 'POST' }).catch(() => null);
      return id;
    },
    onSuccess: invalidate,
  });
}
