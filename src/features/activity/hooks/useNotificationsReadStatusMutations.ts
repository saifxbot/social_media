import { ACTIVITIES_PER_PAGE } from '@/constants';
import { InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { chunk } from 'lodash';
import { useSession } from 'next-auth/react';
import { GetActivity } from '@/types/definitions';

export function useNotificationsReadStatusMutations(
  customQueryKey?: (string | { archived: boolean } | undefined)[]
) {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const markAsReadMutation = useMutation({
    mutationFn: async ({ notificationId }: { notificationId: number }) => {
      const activeUserId = session?.user?.id;
      const res = await fetch(`/api/users/${activeUserId}/notifications/${notificationId}`, {
        method: 'PATCH',
      });

      if (!res.ok) {
        throw new Error('Error marking the notification as read.');
      }

      return true;
    },
    onMutate: async ({ notificationId }) => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        await qc.cancelQueries({ queryKey: ['users', activeUserId, 'notifications'] });

        qc.setQueriesData<any>({ queryKey: ['users', activeUserId, 'notifications'] }, (oldData) => {
          if (!oldData) return oldData;

          if (Array.isArray(oldData)) {
            return oldData.map((n: any) => (n.id === notificationId ? { ...n, isNotificationRead: true } : n));
          }

          if (oldData.pages) {
            return {
              ...oldData,
              pages: oldData.pages.map((page: any[]) =>
                page.map((n: any) => (n.id === notificationId ? { ...n, isNotificationRead: true } : n)),
              ),
            };
          }

          return oldData;
        });
      }
    },
    onSettled: () => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count'] });
      }
    },
  });

  const markAllAsReadMutation = useMutation({
    mutationFn: async () => {
      const activeUserId = session?.user?.id;
      const res = await fetch(`/api/users/${activeUserId}/notifications`, {
        method: 'PATCH',
      });

      if (!res.ok) {
        throw new Error('Error marking all notifications as read.');
      }

      return true;
    },
    onMutate: async () => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        await qc.cancelQueries({ queryKey: ['users', activeUserId, 'notifications'] });

        qc.setQueriesData<any>({ queryKey: ['users', activeUserId, 'notifications'] }, (oldData) => {
          if (!oldData) return oldData;

          if (Array.isArray(oldData)) {
            return oldData.map((n: any) => ({ ...n, isNotificationRead: true }));
          }

          if (oldData.pages) {
            return {
              ...oldData,
              pages: oldData.pages.map((page: any[]) =>
                page.map((n: any) => ({ ...n, isNotificationRead: true })),
              ),
            };
          }

          return oldData;
        });
      }
    },
    onSettled: () => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count'] });
      }
    },
  });

  const archiveMutation = useMutation({
    mutationFn: async ({ notificationId }: { notificationId: number }) => {
      const activeUserId = session?.user?.id;
      const res = await fetch(`/api/users/${activeUserId}/notifications/${notificationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'archive' }),
      });

      if (!res.ok) {
        throw new Error('Error archiving the notification.');
      }

      return true;
    },
    onMutate: async ({ notificationId }) => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        await qc.cancelQueries({ queryKey: ['users', activeUserId, 'notifications'] });

        qc.setQueriesData<any>({ queryKey: ['users', activeUserId, 'notifications'] }, (oldData) => {
          if (!oldData) return oldData;

          if (Array.isArray(oldData)) {
            return oldData.filter((n: any) => n.id !== notificationId);
          }

          if (oldData.pages) {
            return {
              ...oldData,
              pages: oldData.pages.map((page: any[]) => page.filter((n: any) => n.id !== notificationId)),
            };
          }

          return oldData;
        });
      }
    },
    onSettled: () => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count', 'archived'] });
      }
    },
  });

  const unarchiveMutation = useMutation({
    mutationFn: async ({ notificationId }: { notificationId: number }) => {
      const activeUserId = session?.user?.id;
      const res = await fetch(`/api/users/${activeUserId}/notifications/${notificationId}`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'unarchive' }),
      });

      if (!res.ok) {
        throw new Error('Error unarchiving the notification.');
      }

      return true;
    },
    onMutate: async ({ notificationId }) => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        await qc.cancelQueries({ queryKey: ['users', activeUserId, 'notifications'] });

        qc.setQueriesData<any>({ queryKey: ['users', activeUserId, 'notifications'] }, (oldData) => {
          if (!oldData) return oldData;

          if (Array.isArray(oldData)) {
            return oldData.filter((n: any) => n.id !== notificationId);
          }

          if (oldData.pages) {
            return {
              ...oldData,
              pages: oldData.pages.map((page: any[]) => page.filter((n: any) => n.id !== notificationId)),
            };
          }

          return oldData;
        });
      }
    },
    onSettled: () => {
      const activeUserId = session?.user?.id;
      if (activeUserId) {
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count'] });
        qc.invalidateQueries({ queryKey: ['users', activeUserId, 'notifications', 'count', 'archived'] });
      }
    },
  });

  return { markAsReadMutation, markAllAsReadMutation, archiveMutation, unarchiveMutation };
}
