import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { useToast } from '@/hooks/useToast';

export function useDeleteVideoCommentMutation(videoId: number) {
  const queryClient = useQueryClient();
  const t = useTranslations('videos');
  const { showToast } = useToast();

  return useMutation({
    mutationFn: async (commentId: number) => {
      const res = await fetch(`/api/videos/${videoId}/comments/${commentId}`, { method: 'DELETE' });
      if (!res.ok) {
        const data = await res.json().catch(() => ({}));
        throw new Error(data.error || t('somethingWentWrong'));
      }
    },
    onSuccess: () => {
      queryClient.invalidateQueries({ queryKey: ['video-comments', videoId] });
    },
    onError: (error: Error) => {
      showToast({ type: 'error', title: t('somethingWentWrong'), message: error.message });
    },
  });
}
