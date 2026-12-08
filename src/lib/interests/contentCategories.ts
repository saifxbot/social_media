import { ChannelCategory, VideoCategory } from '@prisma/client';
import { INTEREST_CATEGORIES } from './catalog';

/**
 * Bridges the user-facing interests to the coarse categories videos and channels are tagged with
 * (`VideoCategory`, `ChannelCategory`). Most interests map through their catalog category; a few
 * are overridden where a finer match exists. An interest can feed several content categories.
 */

export const CATEGORY_TO_CONTENT: Record<string, VideoCategory[]> = {
  gaming: ['GAMING'],
  music: ['MUSIC'],
  education: ['EDUCATION'],
  entertainment: ['ENTERTAINMENT'],
  tech: ['TECH'],
  sports: ['SPORTS'],
  lifestyle: ['LIFESTYLE'],
  news: ['NEWS'],
  business: ['BUSINESS'],
  science: ['SCIENCE'],
  cooking: ['COOKING'],
  travel: ['TRAVEL'],
  fitness: ['FITNESS'],
  fashion: ['FASHION'],
  art: ['ART'],
  comedy: ['COMEDY'],
  pets: ['PETS'],
};

/** Interests that map to content categories other than their catalog category's; none for now. */
const INTEREST_OVERRIDES: Record<string, VideoCategory[]> = {};

const CATEGORY_OF_INTEREST = new Map<string, string>();
for (const category of INTEREST_CATEGORIES) {
  for (const interest of category.interests) CATEGORY_OF_INTEREST.set(interest.key, category.key);
}

const CHANNEL_CATEGORIES: ReadonlySet<string> = new Set(Object.values(ChannelCategory));

export type WeightedCategory<T extends string> = {
  category: T;
  /** 0–1, relative to the user's strongest category. */
  score: number;
};

export type InterestContentProfile = {
  video: WeightedCategory<VideoCategory>[];
  channel: WeightedCategory<ChannelCategory>[];
};

export const EMPTY_INTEREST_PROFILE: InterestContentProfile = { video: [], channel: [] };

/** Turns a user's interest keys into video/channel categories, strongest first. */
export function buildInterestContentProfile(interestKeys: readonly string[]): InterestContentProfile {
  const weights = new Map<VideoCategory, number>();
  for (const key of interestKeys) {
    const categories = INTEREST_OVERRIDES[key] ?? CATEGORY_TO_CONTENT[CATEGORY_OF_INTEREST.get(key) ?? ''] ?? [];
    for (const category of categories) {
      // An interest spreads one unit of weight across the categories it maps to.
      weights.set(category, (weights.get(category) ?? 0) + 1 / categories.length);
    }
  }

  const ranked = [...weights.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  const max = ranked[0]?.[1] ?? 1;
  const video = ranked.map(([category, weight]) => ({ category, score: weight / max }));
  const channel = video.filter(({ category }) => CHANNEL_CATEGORIES.has(category)) as unknown as WeightedCategory<ChannelCategory>[];
  return { video, channel };
}

/** Override keys that aren't catalog interests (typos); the test asserts this stays empty. */
export function unknownOverrideKeys(): string[] {
  return Object.keys(INTEREST_OVERRIDES).filter((key) => !CATEGORY_OF_INTEREST.has(key));
}

/** Catalog categories without a content mapping; the test asserts this stays empty. */
export function unmappedInterestCategories(): string[] {
  return INTEREST_CATEGORIES.filter((c) => !(c.key in CATEGORY_TO_CONTENT)).map((c) => c.key);
}
