/**
 * Core state transition for accepting a friend request: turns a `FriendRequest` into a
 * mutual `Follow` pair, in one transaction. Used both by an explicit accept (PATCH) and
 * by the implicit auto-accept when two users request each other at the same time.
 */
import prisma from './prisma/prisma';
import { notifyFriendRequestAccepted, resolveFriendRequestActivity } from './friendRequestActivity';

export async function acceptFriendRequest(friendRequest: { id: number; senderId: string; receiverId: string }) {
  const { id, senderId, receiverId } = friendRequest;

  const accepterToSenderFollow = await prisma.$transaction(async (tx) => {
    await tx.friendRequest.delete({ where: { id } });

    const [, accepterFollow] = await Promise.all([
      tx.follow.upsert({
        where: { followerId_followingId: { followerId: senderId, followingId: receiverId } },
        create: { followerId: senderId, followingId: receiverId },
        update: {},
      }),
      tx.follow.upsert({
        where: { followerId_followingId: { followerId: receiverId, followingId: senderId } },
        create: { followerId: receiverId, followingId: senderId },
        update: {},
      }),
    ]);

    return accepterFollow;
  });

  await resolveFriendRequestActivity(id, senderId, receiverId);
  await notifyFriendRequestAccepted(accepterToSenderFollow.id, receiverId, senderId);
}
