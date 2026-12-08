import { useMutation, useQueryClient } from '@tanstack/react-query';
import { trackConfirmedAction } from '@/lib/event-tracker';

export function useLikeVideoMutation() {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (videoId: number) => {
      const res = await fetch(`/api/videos/${videoId}/like`, {
        method: 'POST',
      });
      if (!res.ok) throw new Error('Like failed');
      return res.json();
    },

    onSuccess: (result) => {
      if (result.likedByMe === true) trackConfirmedAction('like');
      // Invalidate all video queries (prefix match covers all category rows)
      queryClient.invalidateQueries({ queryKey: ['videos'] });
    },
  });
}
