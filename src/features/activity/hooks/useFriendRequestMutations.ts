import { InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { GetActivity } from '@/types/definitions';

async function respondToFriendRequest({
  userId,
  requestId,
  action,
}: {
  userId: string;
  requestId: number;
  action: 'accept' | 'decline' | 'cancel';
}) {
  const res = await fetch(`/api/users/${userId}/friend-requests/${requestId}`, {
    method: 'PATCH',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ action }),
  });

  if (!res.ok) throw new Error(`Failed to ${action} friend request.`);
}

/**
 * Accepting/declining/cancelling a friend request deletes its `Activity` row server-side
 * (see `resolveFriendRequestActivity`), so there is nothing left to patch in place — the
 * notification/activity item is removed from every list it could appear in instead.
 */
export function useFriendRequestMutations() {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const notificationsKey = ['users', userId, 'notifications'];
  const activityKey = ['users', userId, 'activity'];
  const previewKey = ['users', userId, 'notifications', 'preview'];

  const respondMutation = useMutation({
    mutationFn: ({
      requestId,
      action,
    }: {
      notificationId: number;
      requestId: number;
      action: 'accept' | 'decline' | 'cancel';
    }) => {
      if (!userId) return Promise.reject(new Error('User not authenticated.'));
      return respondToFriendRequest({ userId, requestId, action });
    },
    onMutate: async ({ notificationId }) => {
      await Promise.all([
        qc.cancelQueries({ queryKey: notificationsKey }),
        qc.cancelQueries({ queryKey: activityKey }),
        qc.cancelQueries({ queryKey: previewKey }),
      ]);

      const previousNotifications = qc.getQueryData<InfiniteData<GetActivity[]>>(notificationsKey);
      const previousActivity = qc.getQueryData<InfiniteData<GetActivity[]>>(activityKey);
      const previousPreview = qc.getQueryData<GetActivity[]>(previewKey);

      const dropItem = (old?: InfiniteData<GetActivity[]>) =>
        old && { ...old, pages: old.pages.map((page) => page.filter((n) => n.id !== notificationId)) };

      qc.setQueryData<InfiniteData<GetActivity[]>>(notificationsKey, dropItem);
      qc.setQueryData<InfiniteData<GetActivity[]>>(activityKey, dropItem);
      qc.setQueryData<GetActivity[]>(previewKey, (old) => old?.filter((n) => n.id !== notificationId));

      return { previousNotifications, previousActivity, previousPreview };
    },
    onError: (_err, _variables, context) => {
      if (!context) return;
      qc.setQueryData(notificationsKey, context.previousNotifications);
      qc.setQueryData(activityKey, context.previousActivity);
      qc.setQueryData(previewKey, context.previousPreview);
    },
    onSuccess: () => {
      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications', 'count'] });
    },
  });

  return { respondMutation };
}
