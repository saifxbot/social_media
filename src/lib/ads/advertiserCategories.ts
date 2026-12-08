/**
 * Advertiser-account business categories.
 * Reuses Business Page categories so stored values and translations stay aligned.
 * UI labels: `useTranslations('pages')` + `labelKey` (e.g. `categories.retail`).
 */
import {
  BUSINESS_PAGE_CATEGORIES,
  translateBusinessPageCategory,
} from '@/lib/businessPage/categories';

export const ADVERTISER_BUSINESS_CATEGORIES = BUSINESS_PAGE_CATEGORIES;
export const translateAdvertiserCategory = translateBusinessPageCategory;

export const KNOWN_ADVERTISER_BUSINESS_CATEGORIES = new Set<string>(
  ADVERTISER_BUSINESS_CATEGORIES.map((c) => c.value),
);
