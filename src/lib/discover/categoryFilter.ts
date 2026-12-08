import type { Prisma, VideoCategory } from '@prisma/client';
import prisma from '@/lib/prisma/prisma';
import { buildInterestContentProfile, CATEGORY_TO_CONTENT } from '@/lib/interests/contentCategories';

/** Discover tab that lists content matching the viewer's saved interests. */
export const FOR_YOU_CATEGORY = 'FOR_YOU';

const VIDEO_CATEGORIES: ReadonlySet<string> = new Set<VideoCategory>([
  'GAMING',
  'MUSIC',
  'EDUCATION',
  'ENTERTAINMENT',
  'TECH',
  'SPORTS',
  'LIFESTYLE',
  'NEWS',
  'BUSINESS',
  'SCIENCE',
  'COOKING',
  'TRAVEL',
  'FITNESS',
  'FASHION',
  'ART',
  'COMEDY',
  'PETS',
  'HISTORY',
  'ARABIC',
  'OTHER',
]);

/** Discover tabs that have no interest-catalog category of their own. */
const EXTRA_TAB_CATEGORIES: Record<string, VideoCategory[]> = {
  SHOP: ['FASHION', 'LIFESTYLE'],
  LEARN: ['EDUCATION'],
  SOCIAL: ['LIFESTYLE'],
  HEALTH: ['FITNESS', 'LIFESTYLE'],
  FINANCE: ['BUSINESS'],
};

export async function resolveVideoCategories(category: string, userId: string): Promise<VideoCategory[]> {
  if (category === FOR_YOU_CATEGORY) {
    const rows = await prisma.userInterest.findMany({ where: { userId }, select: { interestKey: true } });
    return buildInterestContentProfile(rows.map((row) => row.interestKey)).video.map((entry) => entry.category);
  }
  const upper = category.toUpperCase();
  if (EXTRA_TAB_CATEGORIES[upper]) return EXTRA_TAB_CATEGORIES[upper];
  if (VIDEO_CATEGORIES.has(upper)) return [upper as VideoCategory];
  return CATEGORY_TO_CONTENT[category] ?? [];
}

/**
 * Where-clause for a Discover tab: a post matches when its own free-text `category` equals the tab,
 * or any of its videos is tagged with a content category the tab maps to.
 * Returns `undefined` for "all" (and for "For you" when the viewer has no saved interests).
 */
export async function discoverCategoryWhere(
  category: string | undefined,
  userId: string,
): Promise<Prisma.PostWhereInput | undefined> {
  if (!category || category === 'ALL') return undefined;
  const videoCategories = await resolveVideoCategories(category, userId);
  if (category === FOR_YOU_CATEGORY && videoCategories.length === 0) return undefined;
  return {
    OR: [
      { category: { equals: category, mode: 'insensitive' } },
      ...(videoCategories.length ? [{ videos: { some: { category: { in: videoCategories } } } }] : []),
    ],
  };
}
