import prisma from '@/lib/prisma/prisma';
import { GetUser } from '@/types/definitions';
import { includeToUser } from '@/lib/prisma/includeToUser';
import { toGetUser } from '@/lib/prisma/toGetUser';
import { getServerUser } from '@/lib/getServerUser';
import { visibleUserWhere } from '@/lib/user-blocks';
import { canViewUserSubscriptions } from '@/lib/subscription-visibility';
import { genderVisibilityWhere } from '@/lib/genderRestriction';

export interface ProfileView extends GetUser {
  canViewSubscriptions: boolean;
  subscriptionCount: number | null;
}

export async function getProfile(username: string): Promise<ProfileView | null> {
  const [currentUser] = await getServerUser();
  // This is a protected profile surface. Failing open when the server cannot
  // resolve the viewer would bypass the gender-visibility policy entirely.
  if (!currentUser?.id) return null;

  const genderVisibleUsers = await genderVisibilityWhere(currentUser?.id);

  const res = await prisma.user.findFirst({
    where: { username, AND: [visibleUserWhere(currentUser?.id), genderVisibleUsers] },
    include: includeToUser(currentUser?.id),
  });

  if (!res) return null;

  const canViewSubscriptions = await canViewUserSubscriptions({
    viewerId: currentUser?.id,
    ownerId: res.id,
  });
  const subscriptionCount = canViewSubscriptions
    ? await prisma.subscription.count({ where: { userId: res.id } })
    : null;

  return {
    ...toGetUser(res),
    canViewSubscriptions,
    subscriptionCount,
  };
}

export type ProfileUnavailableReason = 'NOT_FOUND' | 'VIEWER_GENDER_MISSING' | 'GENDER_RESTRICTED';

/**
 * Explains why getProfile returned null. Only call it after getProfile failed.
 * Blocked users are reported as NOT_FOUND so a block is never revealed.
 */
export async function getProfileUnavailableReason(username: string): Promise<ProfileUnavailableReason> {
  const [currentUser] = await getServerUser();
  if (!currentUser?.id) return 'NOT_FOUND';

  const target = await prisma.user.findFirst({
    where: { username, ...visibleUserWhere(currentUser.id) },
    select: { id: true },
  });
  if (!target) return 'NOT_FOUND';

  // The account exists and isn't blocked, so the gender-visibility rule hid it.
  const viewer = await prisma.user.findUnique({
    where: { id: currentUser.id },
    select: { gender: true },
  });

  return viewer?.gender ? 'GENDER_RESTRICTED' : 'VIEWER_GENDER_MISSING';
}
