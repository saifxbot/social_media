'use client';

import { useMutation, useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { getFriendSuggestions, hideFriendSuggestion } from '@/features/friends/api';
import { GetUser } from '@/types/definitions';

export const friendSuggestionsQueryKey = (userId?: string, gender?: string | null) =>
  ['friends', 'suggestions', userId, gender] as const;

export function removeFromFriendSuggestionCaches(qc: QueryClient, targetUserId: string) {
  qc.setQueriesData<GetUser[]>(
    { queryKey: ['friends', 'suggestions'] },
    (old) => old?.filter((candidate) => candidate.id !== targetUserId),
  );
}

/**
 * Suggestions list for the Friends tab and the right-rail Suggested widget.
 * Pass a small `limit` where only a few are shown; each limit is cached separately
 * but still matches the `['friends', 'suggestions']` prefix used for updates.
 */
export function useFriendSuggestionsQuery({ limit }: { limit?: number } = {}) {
  const { data: session, status } = useSession();
  const userId = session?.user?.id;

  const query = useQuery<GetUser[]>({
    queryKey: [...friendSuggestionsQueryKey(userId), { limit }],
    queryFn: async () => {
      if (!userId) return [];
      // The API reads the viewer's gender and visibility rules from the database.
      // Do not block this request on a separate full-profile request.
      return getFriendSuggestions(userId, limit);
    },
    enabled: !!userId,
  });
  return { ...query, isLoading: status === 'loading' || query.isLoading };
}

/** Persist a hide so the person stays off Suggestions and the sidebar after refresh. */
export function useDismissFriendSuggestion() {
  const qc = useQueryClient();

  return useMutation({
    mutationFn: hideFriendSuggestion,
    onMutate: async (dismissId: string) => {
      await qc.cancelQueries({ queryKey: ['friends', 'suggestions'] });
      const previousSuggestionLists = qc.getQueriesData<GetUser[]>({ queryKey: ['friends', 'suggestions'] });
      removeFromFriendSuggestionCaches(qc, dismissId);
      return { previousSuggestionLists };
    },
    onError: (_error, _dismissId, context) => {
      context?.previousSuggestionLists.forEach(([key, data]) => {
        qc.setQueryData(key, data);
      });
    },
    onSettled: () => {
      qc.invalidateQueries({ queryKey: ['friends', 'suggestions'] });
    },
  });
}
