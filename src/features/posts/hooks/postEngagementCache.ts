import { QueryClient } from '@tanstack/react-query';
import { GetPost, GetPostBase } from '@/types/definitions';

/**
 * Shared optimistic-update boilerplate for the `['posts', postId]` query
 * cache, used by both the likes and reposts mutation hooks. Every post row
 * (including a repost) has its own independent engagement, so this only
 * ever needs to patch the single cache entry for that post's own id.
 */
export async function optimisticallyUpdatePostEngagement(
  qc: QueryClient,
  postId: number,
  updater: (post: GetPost) => GetPost,
) {
  const queryKey = ['posts', postId];
  await qc.cancelQueries({ queryKey });
  const previousPost = qc.getQueryData<GetPost>(queryKey);

  qc.setQueryData<GetPost>(queryKey, (oldPost) => {
    if (!oldPost) return oldPost;
    return updater(oldPost);
  });

  return previousPost;
}

export function rollbackPostEngagement(qc: QueryClient, postId: number, previousPost: GetPost | undefined) {
  qc.setQueryData(['posts', postId], previousPost);
}

type RepostSnapshot = { card: GetPost | undefined; target: GetPost | undefined };

/**
 * Reposts always act on the ORIGINAL post (the server resolves a repost card
 * to its original). `cardId` is the post being rendered; `targetId` is the
 * original. When they differ, the original's state lives nested in the card's
 * `repostOf`, and may also be cached under its own `['posts', targetId]` key.
 * Patch both so every place the original is shown stays consistent.
 */
export async function optimisticallyUpdateRepostState(
  qc: QueryClient,
  cardId: number,
  targetId: number,
  updater: (post: GetPostBase) => GetPostBase,
): Promise<RepostSnapshot> {
  if (cardId === targetId) {
    const card = await optimisticallyUpdatePostEngagement(qc, cardId, (p) => ({ ...p, ...updater(p) }));
    return { card, target: undefined };
  }

  // The original is nested in the card as `repostOf` (plain repost) or `quoteOf` (repost with text)
  const card = await optimisticallyUpdatePostEngagement(qc, cardId, (p) => {
    if (p.repostOf) return { ...p, repostOf: updater(p.repostOf) };
    if (p.quoteOf) return { ...p, quoteOf: updater(p.quoteOf) };
    return p;
  });
  const target = await optimisticallyUpdatePostEngagement(qc, targetId, (p) => ({ ...p, ...updater(p) }));
  return { card, target };
}

export function rollbackRepostState(qc: QueryClient, cardId: number, targetId: number, snapshot?: RepostSnapshot) {
  if (!snapshot) return;
  qc.setQueryData(['posts', cardId], snapshot.card);
  if (cardId !== targetId) qc.setQueryData(['posts', targetId], snapshot.target);
}
