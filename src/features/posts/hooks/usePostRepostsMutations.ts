'use client';

import { InfiniteData, useMutation, useQueryClient } from '@tanstack/react-query';
import { chunk } from 'lodash';
import { POSTS_PER_PAGE } from '@/constants';
import { PostIds } from '@/types/definitions';
import { useSession } from 'next-auth/react';
import { optimisticallyUpdateRepostState, rollbackRepostState } from './postEngagementCache';

/**
 * @param postId   The post being rendered (may itself be a repost card).
 * @param targetId The ORIGINAL post that is reposted / un-reposted. Equal to
 *                 `postId` unless `postId` is a repost card, in which case it
 *                 is that card's `repostOfId`.
 */
export function usePostRepostsMutations({ postId, targetId = postId }: { postId: number; targetId?: number }) {
  const qc = useQueryClient();
  const { data: session } = useSession();

  // Same list the composer prepends a new post to, so a repost shows up (or goes away) at once
  const listKey = ['users', session?.user?.id, 'posts'];
  const addToList = (repostId: number) =>
    qc.setQueriesData<InfiniteData<PostIds>>({ queryKey: listKey }, (oldData) => {
      if (!oldData) return oldData;
      const all = oldData.pages.flat();
      if (all.some((p) => p.id === repostId)) return oldData;
      const next = [{ id: repostId, commentsShown: false }, ...all];
      if (oldData.pages[0]?.length === 0) return { ...oldData, pages: [next] };
      return { ...oldData, pages: chunk(next, POSTS_PER_PAGE) };
    });
  const removeFromList = (repostId: number) =>
    qc.setQueriesData<InfiniteData<PostIds>>({ queryKey: listKey }, (oldData) => {
      if (!oldData) return oldData;
      const next = oldData.pages.flat().filter((p) => p.id !== repostId);
      return { ...oldData, pages: chunk(next, POSTS_PER_PAGE) };
    });

  const refresh = () =>
    Promise.all([
      qc.invalidateQueries({ queryKey: ['posts', postId] }),
      targetId !== postId ? qc.invalidateQueries({ queryKey: ['posts', targetId] }) : Promise.resolve(),
    ]);

  const repostMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/users/${session?.user?.id}/reposted-posts`, {
        method: 'POST',
        body: JSON.stringify({ postId: targetId }),
        headers: { 'Content-Type': 'application/json' },
      });

      // 409 = already reposted. The server is the source of truth, so the
      // refetch in onSettled corrects the optimistic count (no double +1).
      if (!res.ok && res.status !== 409) throw Error('Error reposting post.');
      const body = (await res.json().catch(() => ({}))) as { id?: number };
      return { id: body.id };
    },
    onSuccess: ({ id }) => {
      if (id) addToList(id);
    },
    onMutate: async () => {
      const snapshot = await optimisticallyUpdateRepostState(qc, postId, targetId, (p) => ({
        ...p,
        _count: { ...p._count, reposts: p._count.reposts + 1 },
        isReposted: true,
      }));
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      rollbackRepostState(qc, postId, targetId, context?.snapshot);
    },
    onSettled: refresh,
  });

  const unRepostMutation = useMutation({
    mutationFn: async () => {
      const res = await fetch(`/api/users/${session?.user?.id}/reposted-posts/${targetId}`, {
        method: 'DELETE',
      });

      // 409 = not reposted. Same as above: reconcile from the server.
      if (!res.ok && res.status !== 409) throw Error('Error un-reposting post.');
      const body = (await res.json().catch(() => ({}))) as { id?: number };
      return { id: body.id };
    },
    onSuccess: ({ id }) => {
      if (id) removeFromList(id);
    },
    onMutate: async () => {
      const snapshot = await optimisticallyUpdateRepostState(qc, postId, targetId, (p) => ({
        ...p,
        _count: { ...p._count, reposts: Math.max(0, p._count.reposts - 1) },
        isReposted: false,
      }));
      return { snapshot };
    },
    onError: (_err, _vars, context) => {
      rollbackRepostState(qc, postId, targetId, context?.snapshot);
    },
    onSettled: refresh,
  });

  return { repostMutation, unRepostMutation };
}
