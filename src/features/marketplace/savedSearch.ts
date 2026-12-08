/**
 * Shared rules for saved searches — what a stored filter set may contain, and how it is
 * described back to the user.
 *
 * A saved search stores the browse query string rather than columns, so this module is
 * what keeps that string honest: only filters that still mean something days later
 * survive normalisation. Both the create form and the API validator go through here, so
 * what the client offers to save and what the server agrees to store cannot drift.
 */
import { MarketplaceBrowseFilters, buildBrowseSearchParams } from './browseFilters';

export const SAVED_SEARCH_LIMIT = 20;
export const SAVED_SEARCH_MAX_NAME_LENGTH = 60;
export const SAVED_SEARCH_MAX_QUERY_LENGTH = 600;

/**
 * Filters worth keeping.
 *
 * `lat`/`lng`/`radiusKm` are deliberately absent: those coordinates came from the
 * browser at the moment of saving, and re-running "within 5 km of where I stood on
 * Tuesday" days later is worse than not filtering by distance at all. `limit`/`offset`
 * are pagination, not criteria. `sort` is kept only so reopening the search restores the
 * ordering — matching ignores it.
 */
const SAVED_SEARCH_KEYS = [
  'category',
  'subcategory',
  'search',
  'minPrice',
  'maxPrice',
  'condition',
  'postedWithin',
  'location',
  'negotiable',
  'sort',
] as const;

const ATTRIBUTE_PREFIX = 'attr_';
/** Same cap the browse parser applies, so a saved search cannot smuggle in more joins. */
const MAX_ATTRIBUTE_FILTERS = 8;

/**
 * Strips a browse query down to the storable filters, with keys in a fixed order so two
 * identical filter sets always produce the same string — that is what makes duplicate
 * detection a plain equality check.
 */
export function normalizeSavedSearchQuery(raw: string): string {
  const input = new URLSearchParams(raw);
  const out = new URLSearchParams();

  for (const key of SAVED_SEARCH_KEYS) {
    const value = input.get(key)?.trim();
    // 'newest' is the default the parser falls back to, so storing it adds nothing.
    if (!value || (key === 'sort' && value === 'newest')) continue;
    if (key === 'category' && value === 'ALL') continue;
    out.set(key, value);
  }

  const attributeKeys = [...input.keys()].filter((key) => key.startsWith(ATTRIBUTE_PREFIX)).sort();
  for (const key of attributeKeys.slice(0, MAX_ATTRIBUTE_FILTERS)) {
    const value = input.get(key)?.trim();
    if (value) out.set(key, value);
  }

  return out.toString();
}

/** The query string a saved search should store for the filters currently applied. */
export function savedSearchQueryFromFilters(filters: MarketplaceBrowseFilters): string {
  // The limit/offset this asks for are dropped by the normaliser; passing 1/0 just keeps
  // the call honest about not wanting a page.
  return normalizeSavedSearchQuery(buildBrowseSearchParams(filters, 1, 0).toString());
}

/** True when the filters are so empty that saving them would just mean "everything". */
export function isEmptySavedSearch(queryString: string): boolean {
  return normalizeSavedSearchQuery(queryString) === '';
}

const CONDITION_LABELS: Record<string, string> = {
  NEW: 'New',
  LIKE_NEW: 'Like new',
  GOOD: 'Good',
  FAIR: 'Fair',
};

const POSTED_WITHIN_LABELS: Record<string, string> = {
  '24h': 'last 24 hours',
  '7d': 'last 7 days',
  '30d': 'last 30 days',
};

/**
 * A short human name for a filter set, used when the user does not type one.
 * `categoryLabel` is passed in because the display names live with the category icons in
 * the client component, and this module has to stay usable on the server.
 */
export function describeSavedSearch(queryString: string, categoryLabel?: string): string {
  const params = new URLSearchParams(queryString);
  const parts: string[] = [];

  const search = params.get('search');
  if (search) parts.push(`“${search}”`);
  if (categoryLabel) parts.push(categoryLabel);
  else if (params.get('subcategory')) parts.push(params.get('subcategory')!);

  const min = params.get('minPrice');
  const max = params.get('maxPrice');
  if (min && max) parts.push(`${min}–${max}`);
  else if (max) parts.push(`under ${max}`);
  else if (min) parts.push(`over ${min}`);

  const conditions = (params.get('condition') ?? '')
    .split(',')
    .map((value) => CONDITION_LABELS[value.trim()])
    .filter(Boolean);
  if (conditions.length) parts.push(conditions.join(', '));

  const location = params.get('location');
  if (location) parts.push(`in ${location}`);

  const postedWithin = POSTED_WITHIN_LABELS[params.get('postedWithin') ?? ''];
  if (postedWithin) parts.push(postedWithin);

  if (params.get('negotiable') === 'true') parts.push('negotiable');

  const name = parts.join(' · ');
  if (!name) return 'All listings';
  return name.length > SAVED_SEARCH_MAX_NAME_LENGTH
    ? `${name.slice(0, SAVED_SEARCH_MAX_NAME_LENGTH - 1).trimEnd()}…`
    : name;
}
