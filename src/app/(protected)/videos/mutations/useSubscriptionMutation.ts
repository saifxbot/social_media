import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trackConfirmedAction } from '@/lib/event-tracker';

interface SubscribeVariables {
  handle: string;
  /** Current state before toggling — true sends DELETE (unsubscribe), false sends POST (subscribe). */
  isSubscribed: boolean;
}

export function useSubscribeMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ handle, isSubscribed }: SubscribeVariables) => {
      const res = await fetch(`/api/channels/${encodeURIComponent(handle)}/subscribe`, {
        method: isSubscribed ? 'DELETE' : 'POST',
      });

      if (!res.ok) {
        throw new Error(isSubscribed ? 'Failed to unsubscribe' : 'Failed to subscribe');
      }

      return res.json();
    },

    onSuccess: (_result, variables) => {
      if (!variables.isSubscribed) trackConfirmedAction('subscribe');
    },

    onSettled: () => {
      // Refresh every cache that carries channel.isSubscribedByMe / subscriberCount
      queryClient.invalidateQueries({ queryKey: ['videos'] });
      queryClient.invalidateQueries({ queryKey: ['video'] });
      queryClient.invalidateQueries({ queryKey: ['playlist-videos'] });
      queryClient.invalidateQueries({ queryKey: ['related-videos'] });
      queryClient.invalidateQueries({ queryKey: ['subscribed-channels'] });
      queryClient.invalidateQueries({ queryKey: ['suggested-channels'] });
      queryClient.invalidateQueries({ queryKey: ['trending-channels'] });
      queryClient.invalidateQueries({ queryKey: ['browse-channels'] });
    },
  });
}
