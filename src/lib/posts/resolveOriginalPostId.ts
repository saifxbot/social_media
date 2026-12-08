import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { ModerationStatus } from '@/types/definitions';

/**
 * Reposting (plain or with text) always acts on the ORIGINAL post: a repost resolves to the
 * post it repeats, and a repost with text (a quote) resolves to the post it quotes, so
 * reposts never chain. If the quoted post is gone or not active, the quote itself is the target.
 */
export async function resolveOriginalPostId(postId: number): Promise<number> {
  let current = postId;
  for (let i = 0; i < 4; i += 1) {
    const post = await prisma.post.findUnique({
      where: { id: current },
      select: { repostOfId: true, isQuote: true, quoteOfId: true },
    });
    if (!post) return current;

    const next = post.repostOfId ?? (post.isQuote ? post.quoteOfId : null);
    if (!next) return current;

    if (!post.repostOfId) {
      const quoted = await prisma.post.findUnique({ where: { id: next }, select: { moderationStatus: true } });
      if (!quoted || quoted.moderationStatus !== ModerationStatus.ACTIVE) return current;
    }
    current = next;
  }
  return current;
}
