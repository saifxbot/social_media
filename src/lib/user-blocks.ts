import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';

export type UserBlockErrorCode = 'SELF_BLOCK' | 'USER_NOT_FOUND';

export class UserBlockServiceError extends Error {
  constructor(public readonly code: UserBlockErrorCode) {
    super(code);
    this.name = 'UserBlockServiceError';
  }
}

/**
 * A UserWhereInput that excludes accounts that must not be reachable by other people: banned
 * by a moderator, or deleted by their owner. Admin/moderation queries should not use it.
 */
export const activeUserWhere: Prisma.UserWhereInput = {
  moderationStatus: { not: 'BANNED' },
  deletedAt: null,
};

/**
 * A UserWhereInput that excludes accounts other people must not reach: banned or deleted
 * users (see `activeUserWhere`), and users who have blocked the viewer or been blocked by
 * them. Applied to search, suggestions, lists and to the author of any content, so a ban
 * takes the account out of all of them at once. Admin/moderation queries should not use it.
 */
export function visibleUserWhere(viewerId: string | undefined): Prisma.UserWhereInput {
  if (!viewerId) return { AND: [activeUserWhere] };

  return {
    AND: [
      activeUserWhere,
      { blocksReceived: { none: { blockerId: viewerId } } },
      { blocksCreated: { none: { blockedId: viewerId } } },
    ],
  };
}

/**
 * Whether two users cannot interact: either blocked the other, or either account is banned or
 * deleted. Every message, friend request and content check goes through this, so a ban cuts the
 * account off from all of them without each caller knowing about moderation status.
 */
export async function areUsersBlocked(userAId: string, userBId: string): Promise<boolean> {
  if (userAId === userBId) return false;

  const [blocks, unreachable] = await Promise.all([
    prisma.userBlock.count({
      where: {
        OR: [
          { blockerId: userAId, blockedId: userBId },
          { blockerId: userBId, blockedId: userAId },
        ],
      },
    }),
    prisma.user.count({ where: { id: { in: [userAId, userBId] }, NOT: activeUserWhere } }),
  ]);

  return blocks > 0 || unreachable > 0;
}

export async function getBlockedPeerIds(userId: string): Promise<string[]> {
  const rows = await prisma.userBlock.findMany({
    where: {
      OR: [{ blockerId: userId }, { blockedId: userId }],
    },
    select: { blockerId: true, blockedId: true },
  });

  return [...new Set(rows.map((row) => (row.blockerId === userId ? row.blockedId : row.blockerId)))];
}

export async function blockUser(blockerId: string, targetUserId: string): Promise<void> {
  if (blockerId === targetUserId) throw new UserBlockServiceError('SELF_BLOCK');

  await prisma.$transaction(async (tx) => {
    const targetExists = await tx.user.count({ where: { id: targetUserId } });
    if (!targetExists) throw new UserBlockServiceError('USER_NOT_FOUND');

    await tx.userBlock.upsert({
      where: { blockerId_blockedId: { blockerId, blockedId: targetUserId } },
      create: { blockerId, blockedId: targetUserId },
      update: {},
    });

    const pairWhere = {
      OR: [
        { followerId: blockerId, followingId: targetUserId },
        { followerId: targetUserId, followingId: blockerId },
      ],
    } satisfies Prisma.FollowWhereInput;

    await tx.follow.deleteMany({ where: pairWhere });
    await tx.friendRequest.deleteMany({
      where: {
        OR: [
          { senderId: blockerId, receiverId: targetUserId },
          { senderId: targetUserId, receiverId: blockerId },
        ],
      },
    });
    await tx.activity.deleteMany({
      where: {
        type: 'CREATE_FOLLOW',
        OR: [
          { sourceUserId: blockerId, targetUserId },
          { sourceUserId: targetUserId, targetUserId: blockerId },
        ],
      },
    });

    await tx.subscription.deleteMany({
      where: {
        OR: [
          { userId: blockerId, channel: { ownerId: targetUserId } },
          { userId: targetUserId, channel: { ownerId: blockerId } },
        ],
      },
    });

    const pageFollows = await tx.businessPageFollow.findMany({
      where: {
        OR: [
          { userId: blockerId, page: { ownerId: targetUserId } },
          { userId: targetUserId, page: { ownerId: blockerId } },
        ],
      },
      select: { pageId: true },
    });
    const affectedPageIds = [...new Set(pageFollows.map(({ pageId }) => pageId))];

    if (affectedPageIds.length > 0) {
      await tx.businessPageFollow.deleteMany({
        where: {
          OR: [
            { userId: blockerId, pageId: { in: affectedPageIds } },
            { userId: targetUserId, pageId: { in: affectedPageIds } },
          ],
        },
      });

      await Promise.all(
        affectedPageIds.map(async (pageId) => {
          const followersCount = await tx.businessPageFollow.count({ where: { pageId } });
          await tx.businessPage.update({ where: { id: pageId }, data: { followersCount } });
        }),
      );
    }
  });
}

export async function unblockUser(blockerId: string, targetUserId: string): Promise<void> {
  await prisma.userBlock.deleteMany({ where: { blockerId, blockedId: targetUserId } });
}
