import { useMutation, useQueryClient, type QueryKey } from '@tanstack/react-query';
import { GetUser } from '@/types/definitions';
import { useSession } from 'next-auth/react';
import { useToast } from '@/hooks/useToast';
import { trackConfirmedAction, trackEvent } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';
import { removeFromFriendSuggestionCaches } from './useFriendSuggestionsQuery';

/** Shared by every friend mutation so onSettled can tell when the last one in a burst finishes. */
const FRIEND_MUTATION_KEY = ['friends', 'mutation'] as const;

type SendRequestResult = { status: 'PENDING_OUTGOING' | 'FRIENDS'; requestId?: number };

const sendRequest = async ({
  userId,
  targetUserId,
}: {
  userId: string;
  targetUserId: string;
}): Promise<SendRequestResult | undefined> => {
  const res = await fetch(`/api/users/${userId}/friend-requests`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ receiverId: targetUserId }),
  });

  if (!res.ok) {
    // 409 = already friends / already pending — treat as no-op; onSettled refetches the real status.
    if (res.status === 409) return;
    let message = 'Failed to send friend request.';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
      else if (data?.reason) message = data.reason;
    } catch {}
    throw new Error(message);
  }

  const data = (await res.json()) as { status?: string; requestId?: number };
  if (data.status === 'FRIENDS') return { status: 'FRIENDS' };
  if (data.status === 'PENDING_OUTGOING' && typeof data.requestId === 'number') {
    return { status: 'PENDING_OUTGOING', requestId: data.requestId };
  }
  return { status: 'PENDING_OUTGOING' };
};

const respondToRequest = async ({
  userId,
  requestId,
  action,
}: {
  userId: string;
  requestId: number;
  action: 'accept' | 'decline' | 'cancel';
}) => {
  const res = await fetch(`/api/users/${userId}/friend-requests/${requestId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });

  if (!res.ok) {
    if (res.status === 409) return;
    let message = `Failed to ${action} friend request.`;
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new Error(message);
  }
};

const unfriend = async ({ userId, targetUserId }: { userId: string; targetUserId: string }) => {
  const res = await fetch(`/api/users/${userId}/following/${targetUserId}`, {
    method: 'DELETE',
  });

  if (!res.ok) {
    if (res.status === 409) return;
    let message = 'Failed to unfriend user.';
    try {
      const data = await res.json();
      if (data?.error) message = data.error;
    } catch {}
    throw new Error(message);
  }
};

export function useFriendsMutations({ targetUserId }: { targetUserId: string }) {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const currentUserId = session?.user?.id;
  const queryKey = ['users', targetUserId];
  const { showToast } = useToast();

  const withAuth = <T>(fn: (userId: string) => Promise<T>) => {
    if (!currentUserId) return Promise.reject(new Error('User not authenticated.'));
    return fn(currentUserId);
  };

  const snapshotAndUpdate = async (update: (user: GetUser) => GetUser) => {
    await qc.cancelQueries({ queryKey });
    const previousTargetUser = qc.getQueryData<GetUser>(queryKey);
    qc.setQueryData<GetUser>(queryKey, (oldTargetUser) => (oldTargetUser ? update(oldTargetUser) : oldTargetUser));
    return { previousTargetUser };
  };

  const onError = (err: Error, _variables: unknown, onMutateResult: unknown) => {
    const context = onMutateResult as
      | { previousTargetUser?: GetUser; previousSuggestionLists?: [QueryKey, GetUser[] | undefined][] }
      | undefined;
    qc.setQueryData(queryKey, context?.previousTargetUser);
    context?.previousSuggestionLists?.forEach(([key, data]) => {
      qc.setQueryData(key, data);
    });
    showToast({ title: 'Something Went Wrong', message: err.message, type: 'error' });
  };

  // The single-user cache (`queryKey` above) is patched optimistically, but this same
  // user can also appear inside list caches (Friends tab, suggestions, search results)
  // that hold their own copies of the GetUser object. Refetch those so they pick up the
  // new friendStatus too, instead of leaving a stale "Add Friend" button behind.
  //
  // When several requests are sent in quick succession, only the last one to settle refetches
  // the shared lists. Refetching after each one fires overlapping requests whose older (stale)
  // responses can land last and overwrite the newer list.
  const onSettled = () => {
    qc.invalidateQueries({ queryKey });
    // This mutation still counts as in flight inside its own onSettled, hence `> 1`.
    if (qc.isMutating({ mutationKey: FRIEND_MUTATION_KEY }) > 1) return;
    qc.invalidateQueries({ queryKey: ['friends'] });
    qc.invalidateQueries({ queryKey: ['search'] });
  };

  const sendRequestMutation = useMutation<SendRequestResult | undefined, Error, void>({
    mutationKey: FRIEND_MUTATION_KEY,
    mutationFn: () => withAuth((userId) => sendRequest({ userId, targetUserId })),
    onMutate: async () => {
      await qc.cancelQueries({ queryKey });
      await qc.cancelQueries({ queryKey: ['friends', 'suggestions'] });
      const previousTargetUser = qc.getQueryData<GetUser>(queryKey);
      const previousSuggestionLists = qc.getQueriesData<GetUser[]>({ queryKey: ['friends', 'suggestions'] });
      qc.setQueryData<GetUser>(queryKey, (oldTargetUser) =>
        oldTargetUser ? { ...oldTargetUser, friendStatus: 'PENDING_OUTGOING' } : oldTargetUser,
      );
      // Drop the person from Friends > Suggestions and the right-rail Suggested widget together.
      removeFromFriendSuggestionCaches(qc, targetUserId);
      return { previousTargetUser, previousSuggestionLists };
    },
    onSuccess: (result) => {
      if (!result) return;
      trackConfirmedAction('friend_request');
      trackEvent({ event_name: EVENTS.FRIEND_REQUEST_SENT, properties: { receiver_id: targetUserId } });
      trackEvent({ event_name: EVENTS.FIRST_FRIEND_REQUEST, properties: { receiver_id: targetUserId } });
      qc.setQueryData<GetUser>(queryKey, (oldTargetUser) => {
        if (!oldTargetUser) return oldTargetUser;
        if (result.status === 'FRIENDS') {
          return {
            ...oldTargetUser,
            friendStatus: 'FRIENDS',
            pendingRequestId: null,
            followerCount: (oldTargetUser.followerCount || 0) + 1,
            followingCount: (oldTargetUser.followingCount || 0) + 1,
          };
        }
        return {
          ...oldTargetUser,
          friendStatus: 'PENDING_OUTGOING',
          pendingRequestId: result.requestId ?? oldTargetUser.pendingRequestId,
        };
      });
    },
    onError,
    onSettled,
  });

  const cancelRequestMutation = useMutation<void, Error, { requestId: number }>({
    mutationKey: FRIEND_MUTATION_KEY,
    mutationFn: ({ requestId }) => withAuth((userId) => respondToRequest({ userId, requestId, action: 'cancel' })),
    onMutate: async () => {
      trackEvent({ event_name: EVENTS.FRIEND_REQUEST_CANCELLED, properties: { receiver_id: targetUserId } });
      return snapshotAndUpdate((user) => ({ ...user, friendStatus: 'NONE', pendingRequestId: null }));
    },
    onError,
    onSettled,
  });

  const acceptRequestMutation = useMutation<void, Error, { requestId: number }>({
    mutationKey: FRIEND_MUTATION_KEY,
    mutationFn: ({ requestId }) => withAuth((userId) => respondToRequest({ userId, requestId, action: 'accept' })),
    onMutate: async () => {
      trackEvent({ event_name: EVENTS.FRIEND_REQUEST_ACCEPTED, properties: { sender_id: targetUserId } });
      removeFromFriendSuggestionCaches(qc, targetUserId);
      return snapshotAndUpdate((user) => ({
        ...user,
        friendStatus: 'FRIENDS',
        pendingRequestId: null,
        followerCount: (user.followerCount || 0) + 1,
        followingCount: (user.followingCount || 0) + 1,
      }));
    },
    onError,
    onSettled,
  });

  const declineRequestMutation = useMutation<void, Error, { requestId: number }>({
    mutationKey: FRIEND_MUTATION_KEY,
    mutationFn: ({ requestId }) => withAuth((userId) => respondToRequest({ userId, requestId, action: 'decline' })),
    onMutate: async () => {
      trackEvent({ event_name: EVENTS.FRIEND_REQUEST_DECLINED, properties: { sender_id: targetUserId } });
      removeFromFriendSuggestionCaches(qc, targetUserId);
      return snapshotAndUpdate((user) => ({ ...user, friendStatus: 'NONE', pendingRequestId: null }));
    },
    onError,
    onSettled,
  });

  const unfriendMutation = useMutation<void, Error, void>({
    mutationKey: FRIEND_MUTATION_KEY,
    mutationFn: () => withAuth((userId) => unfriend({ userId, targetUserId })),
    onMutate: async () => {
      trackEvent({ event_name: EVENTS.UNFRIENDED, properties: { unfriended_user_id: targetUserId } });
      return snapshotAndUpdate((user) => ({
        ...user,
        friendStatus: 'NONE',
        pendingRequestId: null,
        followerCount: Math.max((user.followerCount || 0) - 1, 0),
        followingCount: Math.max((user.followingCount || 0) - 1, 0),
      }));
    },
    onError,
    onSettled,
  });

  return {
    sendRequestMutation,
    cancelRequestMutation,
    acceptRequestMutation,
    declineRequestMutation,
    unfriendMutation,
  };
}
