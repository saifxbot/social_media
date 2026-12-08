/**
 * Interest catalog shown during onboarding and in Settings: the channel categories (minus "Other").
 * Each interest is stored per user by its stable `key` (slug of the label), so labels can be
 * reworded without touching saved data. Add new interests freely; never change an existing key.
 */

export type InterestCategory = {
  key: string;
  label: string;
  interests: string[];
};

/** The channel categories (minus "Other"), each a category with a single interest of the same name. */
const CATEGORY_DEFINITIONS: Array<{ label: string; interests: string[] }> = [
  { label: 'Gaming', interests: ['Gaming'] },
  { label: 'Music', interests: ['Music'] },
  { label: 'Education', interests: ['Education'] },
  { label: 'Entertainment', interests: ['Entertainment'] },
  { label: 'Tech', interests: ['Tech'] },
  { label: 'Sports', interests: ['Sports'] },
  { label: 'Lifestyle', interests: ['Lifestyle'] },
  { label: 'News', interests: ['News'] },
  { label: 'Business', interests: ['Business'] },
  { label: 'Science', interests: ['Science'] },
  { label: 'Cooking', interests: ['Cooking'] },
  { label: 'Travel', interests: ['Travel'] },
  { label: 'Fitness', interests: ['Fitness'] },
  { label: 'Fashion', interests: ['Fashion'] },
  { label: 'Art', interests: ['Art'] },
  { label: 'Comedy', interests: ['Comedy'] },
  { label: 'Pets', interests: ['Pets'] },
];

export function slugifyInterest(label: string): string {
  return label
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/&/g, ' and ')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '');
}

export type Interest = { key: string; label: string; categoryKey: string };

/** Fully expanded catalog. Interests that appear in two categories keep their first position. */
const seen = new Set<string>();
export const INTEREST_CATEGORIES: Array<{ key: string; label: string; interests: Interest[] }> =
  CATEGORY_DEFINITIONS.map((category) => {
    const categoryKey = slugifyInterest(category.label);
    const interests: Interest[] = [];
    for (const label of category.interests) {
      const key = slugifyInterest(label);
      if (seen.has(key)) continue;
      seen.add(key);
      interests.push({ key, label, categoryKey });
    }
    return { key: categoryKey, label: category.label, interests };
  });

export const ALL_INTEREST_KEYS: ReadonlySet<string> = seen;

export const MIN_ONBOARDING_INTERESTS = 3;
export const MAX_INTERESTS = 100;
