import { useQueryClient, useMutation } from '@tanstack/react-query';
import { trackConfirmedAction } from '@/lib/event-tracker';

export function useCreateVideoCommentMutation(videoId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async (data: { content: string; parentId?: number; userId: string }) => {
      const res = await fetch(`/api/videos/${videoId}/comments`, {
        method: 'POST',
        body: JSON.stringify(data),
      });

      if (!res.ok) {
        const data = await res.json();
        // check if error is related to 42
        throw new Error(data.error);
      }

      return res.json();
    },
    onSuccess: () => {
      trackConfirmedAction('comment');
      queryClient.invalidateQueries({ queryKey: ['video-comments', videoId] });
    },
  });
}
