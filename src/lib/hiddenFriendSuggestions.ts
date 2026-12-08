import { Prisma } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';

export type HiddenFriendSuggestionErrorCode = 'SELF_HIDE' | 'USER_NOT_FOUND';

export class HiddenFriendSuggestionError extends Error {
  constructor(public readonly code: HiddenFriendSuggestionErrorCode) {
    super(code);
    this.name = 'HiddenFriendSuggestionError';
  }
}

/** People the viewer already knows or chose not to see in Suggestions. */
export function friendSuggestionExcludeWhere(viewerId: string): Prisma.UserWhereInput {
  return {
    AND: [
      { hiddenFromFriendSuggestions: { none: { userId: viewerId } } },
      { followers: { none: { followerId: viewerId } } },
      { sentFriendRequests: { none: { receiverId: viewerId, status: 'PENDING' } } },
      { receivedFriendRequests: { none: { senderId: viewerId, status: 'PENDING' } } },
    ],
  };
}

export async function hideFriendSuggestion(userId: string, targetUserId: string): Promise<void> {
  if (userId === targetUserId) throw new HiddenFriendSuggestionError('SELF_HIDE');

  const targetExists = await prisma.user.count({ where: { id: targetUserId } });
  if (!targetExists) throw new HiddenFriendSuggestionError('USER_NOT_FOUND');

  await prisma.hiddenFriendSuggestion.upsert({
    where: { userId_hiddenUserId: { userId, hiddenUserId: targetUserId } },
    create: { userId, hiddenUserId: targetUserId },
    update: {},
  });
}
