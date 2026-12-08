import { useQuery } from '@tanstack/react-query';

interface SubscribedChannel {
  id: number;
  name: string;
  handle: string;
  avatar: string | null;
}

export function useSubscribedChannelsQuery() {
  return useQuery<SubscribedChannel[]>({
    queryKey: ['subscribed-channels'],
    queryFn: async () => {
      const response = await fetch('/api/subscriptions');
      if (!response.ok) {
        throw new Error('Failed to fetch subscribed channels');
      }
      return response.json();
    },
    staleTime: 5 * 60 * 1000, // Cache for 5 minutes
    enabled: typeof window !== 'undefined', // Only run on client
  });
}
