import { ModerationStatus } from '@prisma/client';
import { includeUserSummary } from './includeUserSummary';

export const includeToComment = (userId?: string) => ({
  /**
   * The `commentLikes` will only be used to check whether
   * the requestee has liked the comment or not.
   */
  commentLikes: {
    select: {
      id: true,
    },
    where: {
      userId,
    },
  },
  _count: {
    select: {
      commentLikes: true,
      // Only replies the public can see (moderated ones are hidden from the list).
      replies: { where: { moderationStatus: ModerationStatus.ACTIVE } },
    },
  },
  ...includeUserSummary(),
});
