export const includeToUser = (userId: string | undefined) => ({
  // This `followers` here is used only for checking whether
  // the requestee is following the user being rquested.
  followers: {
    where: {
      followerId: userId,
    },
  },
  // Requests the profile owner sent to the viewer (viewer has an incoming request from them).
  sentFriendRequests: {
    where: {
      receiverId: userId,
      status: 'PENDING' as const,
    },
  },
  // Requests the viewer sent to the profile owner (viewer has an outgoing request to them).
  receivedFriendRequests: {
    where: {
      senderId: userId,
      status: 'PENDING' as const,
    },
  },
  // An approved request plus an active channel is the platform's definition
  // of a verified channel owner for cross-gender visibility/interactions.
  channelRequests: {
    where: { status: 'APPROVED' as const },
    select: { id: true },
  },
  channels: true,
  _count: {
    select: {
      followers: true,
      following: true,
    },
  },
});
