import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { ModerationStatus } from '@/types/definitions';
import { areUsersBlocked } from '@/lib/user-blocks';
import { resolveOriginalPostId } from '@/lib/posts/resolveOriginalPostId';
import { canViewPost, getMutualFollowIds } from '@/lib/postVisibility';

export type QuoteTarget = { ok: true; targetId: number; targetUserId: string } | { ok: false; status: 403 | 404 };

const select = {
  id: true,
  userId: true,
  visibility: true,
  allowRepost: true,
  repostOfId: true,
  moderationStatus: true,
} as const;

/**
 * Decide which post a new quote embeds, and whether `viewerId` may quote it.
 * - A plain repost resolves to its original, and a quote (repost with text) resolves to the post it
 *   quotes, so reposts never chain. A normal post is quoted as itself.
 * - 404 when the target is missing, removed, blocked either way, or not visible to the viewer;
 *   403 when its author turned reposting off. Quoting your own post is allowed.
 */
export async function resolveQuoteTarget(viewerId: string, postId: number): Promise<QuoteTarget> {
  const target = await prisma.post.findUnique({ where: { id: await resolveOriginalPostId(postId) }, select });
  if (!target || target.moderationStatus !== ModerationStatus.ACTIVE) return { ok: false, status: 404 };
  if (target.userId !== viewerId && (await areUsersBlocked(viewerId, target.userId))) {
    return { ok: false, status: 404 };
  }

  const mutualFollowIds = target.visibility === 'PUBLIC' ? [] : await getMutualFollowIds(viewerId);
  if (!canViewPost({ post: { visibility: target.visibility, userId: target.userId }, viewerId, mutualFollowIds })) {
    return { ok: false, status: 404 };
  }
  if (!target.allowRepost) return { ok: false, status: 403 };

  return { ok: true, targetId: target.id, targetUserId: target.userId };
}
