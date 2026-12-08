import { useQueryClient, useMutation } from '@tanstack/react-query';
import { UserModerationStatus } from '@prisma/client';
import { ensureApiSuccess } from '@/lib/client/apiError';

export function useUserModerationMutation(userId: string) {
  const queryClient = useQueryClient();

  return useMutation({
    mutationFn: async ({
      userId,
      moderationStatus,
      suspendedUntil,
      reason,
      note,
    }: {
      userId: string;
      moderationStatus: UserModerationStatus | 'unban';
      suspendedUntil: string;
      reason: string;
      note: string;
    }) => {
      const response = await fetch(`/api/admin/moderation/users/${userId}/${moderationStatus}`, {
        method: 'POST',
        body: JSON.stringify({ userId, suspendedUntil, reason, note }),
      });

      await ensureApiSuccess(response, 'Unable to update the user moderation status.');
    },
  });
}
