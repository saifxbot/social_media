/**
 * The filter state shared by <MarketplaceContainer>, <MarketplaceFilters> and useMarketplaceFeed.
 * Values must stay in sync with the parser in ./src/app/api/marketplace/browseQuery.ts.
 */
import { MarketplaceListingCondition } from '@prisma/client';

export type MarketplaceSort = 'newest' | 'price_asc' | 'price_desc' | 'distance';
export type MarketplacePostedWithin = '24h' | '7d' | '30d';

export interface MarketplaceBrowseFilters {
  category: string;
  /** Leaf of the category tree. Only applied when a category is selected. */
  subcategory: string;
  search: string;
  minPrice: string;
  maxPrice: string;
  conditions: MarketplaceListingCondition[];
  postedWithin: MarketplacePostedWithin | '';
  location: string;
  /** Show only listings whose seller accepts offers. */
  negotiableOnly: boolean;
  /** Category-specific field filters, keyed by `AttributeField.key`. */
  attributes: Record<string, string>;
  radiusKm: number | null;
  /** The viewer's coordinates, resolved on demand from the browser. */
  coords: { lat: number; lng: number } | null;
  sort: MarketplaceSort;
}

export const defaultBrowseFilters: MarketplaceBrowseFilters = {
  category: 'ALL',
  subcategory: '',
  search: '',
  minPrice: '',
  maxPrice: '',
  conditions: [],
  postedWithin: '',
  location: '',
  negotiableOnly: false,
  attributes: {},
  radiusKm: null,
  coords: null,
  sort: 'newest',
};

export const SORT_OPTIONS = [
  { value: 'newest', labelKey: 'sortNewest' },
  { value: 'price_asc', labelKey: 'sortPriceAsc' },
  { value: 'price_desc', labelKey: 'sortPriceDesc' },
  { value: 'distance', labelKey: 'sortDistance' },
] as const;

export const POSTED_WITHIN_OPTIONS = [
  { value: '', labelKey: 'postedAnyTime' },
  { value: '24h', labelKey: 'posted24h' },
  { value: '7d', labelKey: 'posted7d' },
  { value: '30d', labelKey: 'posted30d' },
] as const;

export const RADIUS_OPTIONS = [
  { value: null, labelKey: 'radiusAny' as const },
  { value: 5 },
  { value: 10 },
  { value: 25 },
  { value: 50 },
  { value: 100 },
] as const;

export const CONDITION_FILTER_OPTIONS = [
  { value: 'NEW', labelKey: 'conditionNew' },
  { value: 'LIKE_NEW', labelKey: 'conditionLikeNewShort' },
  { value: 'GOOD', labelKey: 'conditionGood' },
  { value: 'FAIR', labelKey: 'conditionFair' },
] as const;

/** Sort and radius are only meaningful once the browser has handed us coordinates. */
export function needsCoords(filters: MarketplaceBrowseFilters) {
  return filters.sort === 'distance' || filters.radiusKm !== null;
}

/** How many filters (beyond category and search) the user has applied — drives the badge count. */
export function activeFilterCount(filters: MarketplaceBrowseFilters) {
  return (
    (filters.minPrice ? 1 : 0) +
    (filters.maxPrice ? 1 : 0) +
    filters.conditions.length +
    (filters.postedWithin ? 1 : 0) +
    (filters.location ? 1 : 0) +
    (filters.radiusKm !== null ? 1 : 0) +
    (filters.subcategory ? 1 : 0) +
    (filters.negotiableOnly ? 1 : 0) +
    Object.values(filters.attributes).filter(Boolean).length
  );
}

export function buildBrowseSearchParams(filters: MarketplaceBrowseFilters, limit: number, offset: number) {
  const params = new URLSearchParams();
  params.set('limit', String(limit));
  params.set('offset', String(offset));
  params.set('sort', filters.sort);

  if (filters.category && filters.category !== 'ALL') {
    params.set('category', filters.category);
    // The server ignores a subcategory sent without its parent, so only send it here.
    if (filters.subcategory) params.set('subcategory', filters.subcategory);
  }
  if (filters.negotiableOnly) params.set('negotiable', 'true');
  for (const [key, value] of Object.entries(filters.attributes)) {
    if (value) params.set(`attr_${key}`, value);
  }
  if (filters.search) params.set('search', filters.search);
  if (filters.minPrice) params.set('minPrice', filters.minPrice);
  if (filters.maxPrice) params.set('maxPrice', filters.maxPrice);
  if (filters.conditions.length) params.set('condition', filters.conditions.join(','));
  if (filters.postedWithin) params.set('postedWithin', filters.postedWithin);
  if (filters.location) params.set('location', filters.location);

  if (filters.coords) {
    params.set('lat', String(filters.coords.lat));
    params.set('lng', String(filters.coords.lng));
    if (filters.radiusKm !== null) params.set('radiusKm', String(filters.radiusKm));
  }

  return params;
}
