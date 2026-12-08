'use client';

import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { useToast } from '@/hooks/useToast';
import { blockUser, getBlockedUsers, unblockUser } from './api';

export const BLOCKED_USERS_QUERY_KEY = ['blocked-users'] as const;

export function useBlockedUsersQuery() {
  return useQuery({
    queryKey: BLOCKED_USERS_QUERY_KEY,
    queryFn: getBlockedUsers,
  });
}

export function useUserBlockMutations() {
  const queryClient = useQueryClient();
  const { showToast } = useToast();

  const refreshBlockSensitiveData = async (targetUserId: string) => {
    queryClient.removeQueries({ queryKey: ['users', targetUserId] });
    await queryClient.invalidateQueries();
  };

  const blockMutation = useMutation({
    mutationFn: blockUser,
    onSuccess: async (_data, targetUserId) => {
      await refreshBlockSensitiveData(targetUserId);
      showToast({ title: 'User blocked', type: 'success' });
    },
    onError: (error: Error) => {
      showToast({ title: 'Could not block user', message: error.message, type: 'error' });
    },
  });

  const unblockMutation = useMutation({
    mutationFn: unblockUser,
    onSuccess: async (_data, targetUserId) => {
      queryClient.setQueryData(
        BLOCKED_USERS_QUERY_KEY,
        (current: { id: string }[] | undefined) => current?.filter(({ id }) => id !== targetUserId),
      );
      await refreshBlockSensitiveData(targetUserId);
      showToast({ title: 'User unblocked', type: 'success' });
    },
    onError: (error: Error) => {
      showToast({ title: 'Could not unblock user', message: error.message, type: 'error' });
    },
  });

  return { blockMutation, unblockMutation };
}
