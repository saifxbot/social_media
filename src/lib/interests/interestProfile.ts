import 'server-only';
import prisma from '@/lib/prisma/prisma';
import { buildInterestContentProfile, EMPTY_INTEREST_PROFILE, type InterestContentProfile } from './contentCategories';

/** The video/channel categories a signed-in user's saved interests point to. Empty for guests. */
export async function getInterestContentProfile(userId: string | undefined): Promise<InterestContentProfile> {
  if (!userId) return EMPTY_INTEREST_PROFILE;
  const rows = await prisma.userInterest.findMany({ where: { userId }, select: { interestKey: true } });
  return rows.length > 0 ? buildInterestContentProfile(rows.map((r) => r.interestKey)) : EMPTY_INTEREST_PROFILE;
}
