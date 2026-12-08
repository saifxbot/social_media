import { useQueryClient, useMutation } from '@tanstack/react-query';
import { useTranslations } from 'next-intl';
import { ReportTargetType } from '@/types/definitions';

export function useReportVideoCommentMutation() {
  const queryClient = useQueryClient();
  const t = useTranslations('videos');
  return useMutation({
    mutationFn: async ({
      commentId,
      reason,
      description,
    }: {
      commentId: number;
      reason: string;
      description: string;
    }) => {
      const res = await fetch('/api/reports', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          targetType: ReportTargetType.VIDEO_COMMENT,
          targetId: commentId,
          reason,
          description,
        }),
      });
      if (!res.ok) {
        const data = await res.json();
        throw new Error(data.error || t('somethingWentWrong'));
      }
      return res.json();
    },
  });
}
