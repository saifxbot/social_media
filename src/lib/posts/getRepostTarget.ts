import type { GetPost, GetPostBase } from '@/types/definitions';

/**
 * The post that a repost button acts on (counts, state, dialog). A repost card shows its
 * original; a repost with text shows the post it quotes; anything else is its own target.
 * Mirrors `resolveOriginalPostId` on the server.
 */
export function getRepostTarget(post: GetPost): GetPostBase {
  if (post.repostOf) return post.repostOf;
  if (post.isQuote && post.quoteOf && !post.quoteUnavailable) return post.quoteOf;
  return post;
}
