'use client';

import { useEffect } from 'react';
import { useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { useTranslations } from 'next-intl';
import { useWebSocket } from '@/hooks/useWebSocket';
import { useToast } from '@/hooks/useToast';
import {
  COMMENT_REMOVED_EVENT,
  type CommentRemovedPayload,
} from '@/lib/moderation/commentModerationEvents';

/**
 * Listens for async auto-moderation removals: toast the author, drop the comment
 * from React Query caches, and refresh notification badges.
 */
export function useCommentModerationRealtime() {
  const { data: session } = useSession();
  const userId = session?.user?.id;
  const { on } = useWebSocket();
  const qc = useQueryClient();
  const { showToast } = useToast();
  const t = useTranslations('comments');

  useEffect(() => {
    if (!userId) return;

    return on(COMMENT_REMOVED_EVENT, (payload: CommentRemovedPayload) => {
      if (!payload?.commentId) return;

      showToast({
        title: t('removedBySafetyTitle'),
        message: t('removedBySafetyMessage'),
        type: 'warning',
      });

      if (payload.kind === 'video_comment' && payload.videoId != null) {
        qc.invalidateQueries({ queryKey: ['video-comments', payload.videoId] });
      }

      if (payload.kind === 'comment' && payload.postId != null) {
        qc.invalidateQueries({ queryKey: ['posts', payload.postId, 'comments'] });
        qc.invalidateQueries({ queryKey: ['posts', payload.postId] });
        qc.invalidateQueries({
          predicate: (q) => q.queryKey[0] === 'comments' && q.queryKey[2] === 'replies',
        });
      }

      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications'] });
      qc.invalidateQueries({ queryKey: ['users', userId, 'notifications', 'count'] });
    });
  }, [userId, on, qc, showToast, t]);
}
