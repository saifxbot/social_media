import { Prisma, PostVisibility, ModerationStatus } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { visibleUserWhere } from '@/lib/user-blocks';

/**
 * A "friend" for post visibility purposes is a mutual follow —
 * the viewer follows the author AND the author follows the viewer back.
 * UNLISTED posts are visible only to the author and their friends.
 */
export async function getMutualFollowIds(viewerId: string | undefined): Promise<string[]> {
  if (!viewerId) return [];
  const [following, followers] = await Promise.all([
    prisma.follow.findMany({
      where: { followerId: viewerId },
      select: { followingId: true },
    }),
    prisma.follow.findMany({
      where: { followingId: viewerId },
      select: { followerId: true },
    }),
  ]);
  const followerSet = new Set(followers.map((f) => f.followerId));
  return following.map((f) => f.followingId).filter((id) => followerSet.has(id));
}

export function postVisibilityWhere({
  viewerId,
  mutualFollowIds,
}: {
  viewerId: string | undefined;
  mutualFollowIds: string[];
}): Prisma.PostWhereInput {
  if (!viewerId) {
    return { visibility: PostVisibility.PUBLIC };
  }
  return {
    OR: [
      { userId: viewerId },
      { visibility: PostVisibility.PUBLIC },
      { visibility: PostVisibility.UNLISTED, userId: { in: mutualFollowIds } },
    ],
  };
}

/**
 * A plain repost renders its original live, so it may only be listed when the viewer could
 * also see the original: not private/unlisted to them, and not by a user who blocked them (or
 * whom they blocked). Hidden, not deleted: it reappears if the original becomes visible again.
 * Add it to the AND list of every listing that can contain plain reposts.
 */
export function repostOriginalVisibleWhere({
  viewerId,
  mutualFollowIds,
}: {
  viewerId: string | undefined;
  mutualFollowIds: string[];
}): Prisma.PostWhereInput {
  return {
    OR: [
      { repostOfId: null },
      {
        repostOf: {
          AND: [postVisibilityWhere({ viewerId, mutualFollowIds }), { user: visibleUserWhere(viewerId) }],
        },
      },
    ],
  };
}

export function canViewPost({
  post,
  viewerId,
  mutualFollowIds,
}: {
  post: { visibility: PostVisibility; userId: string };
  viewerId: string | undefined;
  mutualFollowIds: string[];
}): boolean {
  if (post.visibility === PostVisibility.PUBLIC) return true;
  if (!viewerId) return false;
  if (post.userId === viewerId) return true;
  if (post.visibility === PostVisibility.UNLISTED) return mutualFollowIds.includes(post.userId);
  return false;
}

/**
 * Posts the public may see (checklist item 2 / the PDF's "any content query served to
 * public users must respect moderationStatus"): ACTIVE, and for a repost, its original
 * too — otherwise the repost would still show the removed content. Add it to the AND
 * list of every public post listing.
 */
export const ACTIVE_POST_WHERE: Prisma.PostWhereInput = {
  moderationStatus: ModerationStatus.ACTIVE,
  OR: [{ repostOfId: null }, { repostOf: { moderationStatus: ModerationStatus.ACTIVE } }],
};

/**
 * Single-post version of ACTIVE_POST_WHERE. Read fresh on every request (the cached post
 * payload doesn't carry moderationStatus and nothing busts it on moderation).
 */
export async function isPostPubliclyVisible(postId: number): Promise<boolean> {
  const post = await prisma.post.findUnique({
    where: { id: postId },
    select: { moderationStatus: true, repostOf: { select: { moderationStatus: true } } },
  });
  if (!post || post.moderationStatus !== ModerationStatus.ACTIVE) return false;
  return !post.repostOf || post.repostOf.moderationStatus === ModerationStatus.ACTIVE;
}
