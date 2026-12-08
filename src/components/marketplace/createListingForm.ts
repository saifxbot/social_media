import { z } from 'zod';
import { DEFAULT_MARKETPLACE_CURRENCY, MAX_MARKETPLACE_PRICE } from '@/lib/formatPrice';

export const MARKETPLACE_CATEGORY_OPTIONS = [
  { value: 'VEHICLES', labelKey: 'categoryVehicles' },
  { value: 'PROPERTY_RENTALS', labelKey: 'categoryProperty' },
  { value: 'APPAREL', labelKey: 'categoryApparel' },
  { value: 'ELECTRONICS', labelKey: 'categoryElectronics' },
  { value: 'HOME_GOODS', labelKey: 'categoryHomeGoods' },
  { value: 'HOBBIES', labelKey: 'categoryHobbies' },
  { value: 'FAMILY', labelKey: 'categoryFamily' },
  { value: 'GARDEN_OUTDOOR', labelKey: 'categoryGarden' },
  { value: 'SPORTS_OUTDOORS', labelKey: 'categorySports' },
  { value: 'BOOKS_MEDIA', labelKey: 'categoryBooks' },
  { value: 'TOYS_GAMES', labelKey: 'categoryToys' },
  { value: 'PETS_SUPPLIES', labelKey: 'categoryPets' },
  { value: 'FOOD', labelKey: 'categoryFood' },
  { value: 'OTHER', labelKey: 'categoryOther' },
] as const;

export const MARKETPLACE_CONDITION_OPTIONS = [
  { value: 'NEW', labelKey: 'conditionNew' },
  { value: 'LIKE_NEW', labelKey: 'conditionUsedLikeNew' },
  { value: 'GOOD', labelKey: 'conditionUsedGood' },
  { value: 'FAIR', labelKey: 'conditionUsedFair' },
] as const;

export function translateCategoryLabel(
  t: (key: string) => string,
  value: string,
): string | undefined {
  const option = MARKETPLACE_CATEGORY_OPTIONS.find((c) => c.value === value);
  if (!option?.labelKey) return undefined;
  return t(option.labelKey);
}

export function translateConditionLabel(
  t: (key: string) => string,
  value: string,
): string | undefined {
  const option = MARKETPLACE_CONDITION_OPTIONS.find((c) => c.value === value);
  return option ? t(option.labelKey) : undefined;
}

export const listingFormSchema = z.object({
  title: z.string().min(1, 'Title is required').max(100, 'Title must be 100 characters or fewer'),
  description: z.string().max(2000, 'Description must be 2000 characters or fewer').default(''),
  price: z
    .number()
    .min(0, 'Price must be 0 or more')
    .max(MAX_MARKETPLACE_PRICE, `Price cannot exceed ${MAX_MARKETPLACE_PRICE.toLocaleString('en-US')}`),
  category: z.enum([
    'VEHICLES',
    'PROPERTY_RENTALS',
    'APPAREL',
    'ELECTRONICS',
    'HOME_GOODS',
    'HOBBIES',
    'FAMILY',
    'GARDEN_OUTDOOR',
    'SPORTS_OUTDOORS',
    'BOOKS_MEDIA',
    'TOYS_GAMES',
    'PETS_SUPPLIES',
    'FOOD',
    'OTHER',
  ]),
  // Leaf of the category tree; '' means the seller did not narrow it down.
  subcategory: z.string().max(60).default(''),
  condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).default('GOOD'),
  currency: z.string().min(1).max(10).default(DEFAULT_MARKETPLACE_CURRENCY),
  quantity: z.number().int().min(1, 'Quantity must be at least 1').max(999).default(1),
  isNegotiable: z.boolean().default(false),
  /** Saved but unpublished — only the seller can see a draft. */
  isDraft: z.boolean().default(false),
  /** Category-specific fields, keyed by `AttributeField.key`. */
  attributes: z.record(z.string(), z.string()).default({}),
  location: z.string().max(120).default(''),
  // Set only when the seller taps "Use my location"; enables the buyer-side distance filter.
  latitude: z.number().min(-90).max(90).nullable().default(null),
  longitude: z.number().min(-180).max(180).nullable().default(null),
  images: z.array(z.string()).min(1, 'Add at least one photo'),
});

export type ListingFormValues = z.infer<typeof listingFormSchema>;

export const defaultListingFormValues: ListingFormValues = {
  title: '',
  description: '',
  price: 0,
  category: 'OTHER',
  subcategory: '',
  condition: 'GOOD',
  currency: DEFAULT_MARKETPLACE_CURRENCY,
  quantity: 1,
  isNegotiable: false,
  isDraft: false,
  attributes: {},
  location: '',
  latitude: null,
  longitude: null,
  images: [],
};
