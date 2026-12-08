import { useQueryClient, useMutation } from '@tanstack/react-query';

export function useLikeVideoCommentMutation(videoId: number) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({ commentId, userId, liked }: { commentId: number; userId: string; liked: boolean }) => {
      const res = await fetch(`/api/videos/${videoId}/comments/${commentId}/like`, {
        method: liked ? 'DELETE' : 'POST',
        body: JSON.stringify({ userId }),
      });
      if (!res.ok) throw new Error('Failed to update comment like');
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['video-comments', videoId] });
    },
  });
}
