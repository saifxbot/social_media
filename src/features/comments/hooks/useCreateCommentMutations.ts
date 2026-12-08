import { useMutation, useQueryClient } from '@tanstack/react-query';
import { GetComment, GetPost } from '@/types/definitions';
import { useErrorNotifier } from '@/hooks/useErrorNotifier';
import { useToast } from '@/hooks/useToast';
import { trackConfirmedAction, trackEvent } from '@/lib/event-tracker';
import { EVENTS } from '@/lib/analytics-events';

export function useCreateCommentMutations() {
  const qc = useQueryClient();
  const { showToast } = useToast();
  const { notifyError } = useErrorNotifier();

  const createCommentMutation = useMutation({
    mutationFn: async ({ postId, content }: { postId: number; content: string }) => {
      const res = await fetch(`/api/posts/${postId}/comments`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.errorMessage || errorData.error || res.statusText);
      }
      return (await res.json()) as GetComment;
    },
    onSuccess: (createdComment) => {
      trackConfirmedAction('comment');
      // Track comment creation
      trackEvent({
        event_name: EVENTS.FIRST_COMMENT,
        content_id: String(createdComment.postId),
        properties: {
          post_id: String(createdComment.postId),
          comment_id: String(createdComment.id),
        },
      });

      qc.setQueryData<GetComment[]>(['posts', createdComment.postId, 'comments'], (oldComments) => {
        if (!oldComments) return oldComments;
        return [...oldComments, createdComment];
      });

      qc.setQueryData<GetPost>(['posts', createdComment.postId], (oldPost) => {
        if (!oldPost) return oldPost;
        return {
          ...oldPost,
          _count: {
            ...oldPost._count,
            comments: oldPost._count.comments + 1,
          },
        };
      });

      showToast({
        title: 'Success',
        message: 'Your comment has been created.',
        type: 'success',
      });
    },
    onError: (err) => {
      notifyError(err);
    },
  });

  const createReplyMutation = useMutation({
    mutationFn: async ({ parentId, content }: { parentId: number; content: string }) => {
      const res = await fetch(`/api/comments/${parentId}/replies`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
        },
        body: JSON.stringify({
          content,
        }),
      });

      if (!res.ok) {
        const errorData = await res.json().catch(() => ({}));
        throw new Error(errorData.errorMessage || errorData.error || res.statusText);
      }
      return (await res.json()) as GetComment;
    },
    onSuccess: (createdReply) => {
      trackConfirmedAction('comment');
      qc.setQueryData<GetComment[]>(['comments', createdReply.parentId, 'replies'], (oldReplies) => {
        if (!oldReplies) return oldReplies;
        return [...oldReplies, createdReply];
      });

      qc.setQueryData<GetComment[]>(['posts', createdReply.postId, 'comments'], (oldComments) => {
        if (!oldComments) return oldComments;
        return oldComments.map((comment) => {
          if (comment.id === createdReply.parentId) {
            return {
              ...comment,
              _count: {
                ...comment._count,
                replies: comment._count.replies + 1,
              },
            };
          }
          return comment;
        });
      });

      qc.setQueryData<GetPost>(['posts', createdReply.postId], (oldPost) => {
        if (!oldPost) return oldPost;
        return {
          ...oldPost,
          _count: {
            ...oldPost._count,
            comments: oldPost._count.comments + 1,
          },
        };
      });

      showToast({
        title: 'Success',
        message: 'Your reply has been created.',
        type: 'success',
      });
    },
    onError: (err) => {
      notifyError(err);
    },
  });

  return {
    createCommentMutation,
    createReplyMutation,
  };
}
