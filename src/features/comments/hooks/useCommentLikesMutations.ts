import { QueryKey, useMutation, useQueryClient } from '@tanstack/react-query';
import { useSession } from 'next-auth/react';
import { GetComment } from '@/types/definitions';
import { trackConfirmedAction } from '@/lib/event-tracker';

function patchCommentLike(comments: GetComment[] | undefined, commentId: number, isLiked: boolean) {
  if (!comments) return comments;
  const targetId = Number(commentId);

  return comments.map((comment) => {
    if (Number(comment.id) !== targetId) return comment;
    if (comment.isLiked === isLiked) return comment;

    const current = comment._count?.commentLikes ?? 0;
    return {
      ...comment,
      isLiked,
      _count: {
        ...comment._count,
        commentLikes: Math.max(0, current + (isLiked ? 1 : -1)),
      },
    };
  });
}

export function useCommentLikesMutations({ queryKey }: { queryKey: QueryKey }) {
  const qc = useQueryClient();
  const { data: session } = useSession();
  const userId = session?.user?.id;

  const likeUnlikeOptimisticSetter = ({ commentId, isLiked }: { commentId: number; isLiked: boolean }) => {
    qc.setQueryData<GetComment[]>(queryKey, (oldComments) => patchCommentLike(oldComments, commentId, isLiked));
  };

  const likeCommentMutation = useMutation({
    mutationFn: async ({ commentId }: { commentId: number }) => {
      if (!userId) throw Error('You need to be signed in to like a comment.');
      const res = await fetch(`/api/users/${userId}/liked-comments`, {
        method: 'POST',
        body: JSON.stringify({ commentId }),
        headers: {
          'Content-Type': 'application/json',
        },
      });

      if (!res.ok) {
        /**
         * No need to throw an error when there is a 409 conflict.
         * Why? Trying to like an already liked post should not
         * roll back the optimistic LIKE mutation.
         */
        if (res.status === 409) return false;
        throw Error('Error liking post.');
      }

      return true;
    },
    onSuccess: (created) => {
      if (created) trackConfirmedAction('like');
    },
    onMutate: async ({ commentId }) => {
      // Cancel any outgoing refetches
      await qc.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousComments = qc.getQueryData(queryKey);

      // Optimistically update posts
      likeUnlikeOptimisticSetter({ commentId, isLiked: true });

      // Return a context object with the snapshotted value
      return { previousComments };
    },
    onError: (err, _, context) => {
      qc.setQueryData(queryKey, context?.previousComments);
    },
  });

  const unLikeCommentMutation = useMutation({
    mutationFn: async ({ commentId }: { commentId: number }) => {
      if (!userId) throw Error('You need to be signed in to unlike a comment.');
      const res = await fetch(`/api/users/${userId}/liked-comments/${commentId}`, {
        method: 'DELETE',
      });

      if (!res.ok) {
        /**
         * No need to throw an error when there is a 409 conflict.
         * Why? Trying to unlike a post that is not liked yet should
         * NOT roll back the optimistic UNLIKE mutation.
         */
        if (res.status === 409) return true;
        throw Error('Error unliking post.');
      }

      return true;
    },
    onMutate: async ({ commentId }) => {
      // Cancel any outgoing refetches
      await qc.cancelQueries({ queryKey });

      // Snapshot the previous value
      const previousComments = qc.getQueryData(queryKey);

      // Optimistically update posts
      likeUnlikeOptimisticSetter({ commentId, isLiked: false });

      // Return a context object with the snapshotted value
      return { previousComments };
    },
    onError: (err, _, context) => {
      qc.setQueryData(queryKey, context?.previousComments);
    },
  });

  return { likeCommentMutation, unLikeCommentMutation };
}
