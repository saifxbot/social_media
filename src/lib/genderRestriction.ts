import prisma from '@/lib/prisma/prisma';
import { ChannelRequestStatus, ModerationStatus, Prisma } from '@prisma/client';
import {
  evaluateGenderInteraction,
  GenderCheckResult,
  GenderPolicyUser,
  OPPOSITE_GENDER_DM_MESSAGE,
  toDirectMessageGenderResult,
} from './genderEvaluation';

export {
  evaluateGenderInteraction,
  OPPOSITE_GENDER_DM_MESSAGE,
  type GenderCheckResult,
  type GenderPolicyUser,
};

/**
 * Validates whether two users can interact (friend/follow or direct message)
 * based on gender restrictions and verified channel ownership.
 *
 * Rule: Male cannot friend/message Female and vice versa,
 * UNLESS at least one user is a verified channel owner.
 */
export async function validateGenderInteraction(
  sourceUserId: string,
  targetUserId: string,
): Promise<GenderCheckResult> {
  if (sourceUserId === targetUserId) {
    return { isAllowed: true };
  }

  const [sourceUser, targetUser] = await Promise.all([
    prisma.user.findUnique({
      where: { id: sourceUserId },
      select: {
        id: true,
        gender: true,
        channelRequests: {
          where: { status: ChannelRequestStatus.APPROVED },
          select: { id: true },
          take: 1,
        },
        channels: {
          where: { moderationStatus: ModerationStatus.ACTIVE, terminatedAt: null },
          select: { id: true },
          take: 1,
        },
      },
    }),
    prisma.user.findUnique({
      where: { id: targetUserId },
      select: {
        id: true,
        gender: true,
        channelRequests: {
          where: { status: ChannelRequestStatus.APPROVED },
          select: { id: true },
          take: 1,
        },
        channels: {
          where: { moderationStatus: ModerationStatus.ACTIVE, terminatedAt: null },
          select: { id: true },
          take: 1,
        },
      },
    }),
  ]);

  return evaluateGenderInteraction(
    sourceUser
      ? {
          gender: sourceUser.gender,
          isVerifiedChannelOwner: sourceUser.channelRequests.length > 0 && sourceUser.channels.length > 0,
        }
      : null,
    targetUser
      ? {
          gender: targetUser.gender,
          isVerifiedChannelOwner: targetUser.channelRequests.length > 0 && targetUser.channels.length > 0,
        }
      : null,
  );
}

/** validateGenderInteraction for direct messages: refusals use the messaging wording. */
export async function validateDirectMessageGender(
  sourceUserId: string,
  targetUserId: string,
): Promise<GenderCheckResult> {
  return toDirectMessageGenderResult(await validateGenderInteraction(sourceUserId, targetUserId));
}

const verifiedChannelOwnerWhere: Prisma.UserWhereInput = {
  AND: [
    { channelRequests: { some: { status: ChannelRequestStatus.APPROVED } } },
    { channels: { some: { moderationStatus: ModerationStatus.ACTIVE, terminatedAt: null } } },
  ],
};

/**
 * Builds the server-side visibility rule used by user search and profile queries.
 * A personal account can see itself, same-gender personal accounts, and verified
 * channel owners. A verified channel owner can see all otherwise-visible users.
 */
export async function genderVisibilityWhere(viewerId: string | undefined): Promise<Prisma.UserWhereInput> {
  if (!viewerId) return {};

  const viewer = await prisma.user.findUnique({
    where: { id: viewerId },
    select: {
      gender: true,
      channelRequests: {
        where: { status: ChannelRequestStatus.APPROVED },
        select: { id: true },
        take: 1,
      },
      channels: {
        where: { moderationStatus: ModerationStatus.ACTIVE, terminatedAt: null },
        select: { id: true },
        take: 1,
      },
    },
  });

  if (!viewer) return { id: { equals: viewerId } };
  if (viewer.channelRequests.length > 0 && viewer.channels.length > 0) return {};

  return {
    OR: [{ id: viewerId }, ...(viewer.gender ? [{ gender: viewer.gender }] : []), verifiedChannelOwnerWhere],
  };
}
