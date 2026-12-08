/**
 * Use this function to convert the returned user from a prisma
 * query that uses the `includeToUser()` function to the GetUser
 * type.
 */

import { FindUserResult, GetUser } from '@/types/definitions';
import { fileNameToUrl } from '../storage/fileNameToUrl';

export const toGetUser = (findUserResult: FindUserResult): GetUser => {
  const followerCount = findUserResult?._count.followers || 0;
  const followingCount = findUserResult?._count.following || 0;

  // Exclude `followers`, the pending-request arrays, `channels` and `count` as they're
  // not required in `GetUser`. The `rest` below contains the properties
  // of the `User` type of @prisma/client.
  // eslint-disable-next-line @typescript-eslint/naming-convention
  const { followers, sentFriendRequests, receivedFriendRequests, channelRequests, channels, _count, ...rest } = findUserResult;

  const isFriend = followers.length === 1;
  const incomingRequest = sentFriendRequests[0]; // they sent the viewer a request
  const outgoingRequest = receivedFriendRequests[0]; // the viewer sent them a request

  const friendStatus: GetUser['friendStatus'] = isFriend
    ? 'FRIENDS'
    : incomingRequest
    ? 'PENDING_INCOMING'
    : outgoingRequest
    ? 'PENDING_OUTGOING'
    : 'NONE';

  const userResponse: GetUser = {
    ...rest,
    // The `name` and `username` are guaranteed to be filled after the user's registration
    name: rest.name!,
    username: rest.username!,
    // Convert the `profilePhoto` and `coverPhoto` file names to a full Bunny CDN URL
    profilePhoto: fileNameToUrl(rest.profilePhoto),
    coverPhoto: fileNameToUrl(rest.coverPhoto),
    followerCount,
    followingCount,
    friendStatus,
    pendingRequestId: incomingRequest?.id ?? outgoingRequest?.id ?? null,
    hasChannel: !!channels && channels.length > 0,
    isVerifiedChannelOwner:
      channelRequests.length > 0 &&
      channels.some((channel) => channel.moderationStatus === 'ACTIVE' && channel.terminatedAt === null),
    channelHandle: channels && channels.length > 0 ? channels[0].handle : null,
    googleRefreshToken: null,
    googleScopes: null,
  };

  return userResponse;
};
