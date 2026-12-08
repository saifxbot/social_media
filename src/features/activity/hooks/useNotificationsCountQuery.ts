import { getNotificationsCount } from '@/lib/client_data_fetching/getNotificationsCount';
import { useQuery } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';

export function useNotificationsCountQuery(options?: { archived?: boolean }) {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const archived = options?.archived === true;

  return useQuery<number>({
    queryKey: archived
      ? ['users', userId, 'notifications', 'count', 'archived']
      : ['users', userId, 'notifications', 'count'],
    queryFn: async () => getNotificationsCount({ userId: userId!, archived }),
    // Every open tab polls this; 30s keeps the badge current without a request every 5s.
    // Background tabs don't poll, and read/unread actions refresh it immediately.
    refetchInterval: 30_000,
    enabled: !!userId,
  });
}
