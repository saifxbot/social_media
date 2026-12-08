/**
 * Writes friend-request lifecycle events into the shared `Activity` table that powers
 * the notifications page.
 *
 * Convention: for `type: 'CREATE_FOLLOW'`, `sourceId` is the `FriendRequest.id`, so a
 * pending notification can always be resolved (accepted/declined/cancelled) back to the
 * request it came from. For `type: 'FRIEND_REQUEST_ACCEPTED'`, `sourceId` is the id of
 * the `Follow` row created for the accepter -> sender direction.
 */
import prisma from './prisma/prisma';

export async function createFriendRequestActivity(friendRequestId: number, senderId: string, receiverId: string) {
  await prisma.activity.create({
    data: {
      type: 'CREATE_FOLLOW',
      sourceId: friendRequestId,
      sourceUserId: senderId,
      targetUserId: receiverId,
    },
  });
}

/** Removes the pending "sent you a friend request" notification once it's been acted on. */
export async function resolveFriendRequestActivity(friendRequestId: number, senderId: string, receiverId: string) {
  await prisma.activity.deleteMany({
    where: {
      type: 'CREATE_FOLLOW',
      sourceId: friendRequestId,
      sourceUserId: senderId,
      targetUserId: receiverId,
    },
  });
}

/** Notifies the original sender that their friend request was accepted. */
export async function notifyFriendRequestAccepted(accepterFollowId: number, accepterId: string, senderId: string) {
  await prisma.activity.create({
    data: {
      type: 'FRIEND_REQUEST_ACCEPTED',
      sourceId: accepterFollowId,
      sourceUserId: accepterId,
      targetUserId: senderId,
    },
  });
}
