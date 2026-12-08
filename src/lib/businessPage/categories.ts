/** Canonical English values stored on BusinessPage.category — never localize these. */
export const BUSINESS_PAGE_CATEGORIES = [
  { value: 'Food & Beverage', labelKey: 'categories.foodBeverage' },
  { value: 'Fashion & Clothing', labelKey: 'categories.fashionClothing' },
  { value: 'Education', labelKey: 'categories.education' },
  { value: 'Health & Wellness', labelKey: 'categories.healthWellness' },
  { value: 'Services', labelKey: 'categories.services' },
  { value: 'Retail', labelKey: 'categories.retail' },
  { value: 'Real Estate', labelKey: 'categories.realEstate' },
  { value: 'Finance (Halal)', labelKey: 'categories.financeHalal' },
  { value: 'Travel', labelKey: 'categories.travel' },
  { value: 'Tech & Software', labelKey: 'categories.techSoftware' },
  { value: 'Media & Publishing', labelKey: 'categories.mediaPublishing' },
  { value: 'Charity & NGO', labelKey: 'categories.charityNgo' },
  { value: 'Other', labelKey: 'categories.other' },
] as const;

export type BusinessPageCategoryLabelKey = (typeof BUSINESS_PAGE_CATEGORIES)[number]['labelKey'];

/** Resolve a stored category value to a translated label (falls back to the raw value). */
export function translateBusinessPageCategory(
  t: (key: BusinessPageCategoryLabelKey) => string,
  value: string,
): string {
  const option = BUSINESS_PAGE_CATEGORIES.find((c) => c.value === value);
  return option ? t(option.labelKey) : value;
}
