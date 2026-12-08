/**
 * Category-specific listing fields — the "Vehicles asks for mileage, Property asks for
 * bedrooms" behaviour.
 *
 * Values are persisted as key/value rows in `MarketplaceListingAttribute` rather than
 * as columns, because the field set differs per category and grows over time. The
 * definitions below drive three things at once: which inputs the create/edit form
 * renders, which keys the API accepts, and which extra filters the browse page offers.
 */
import { MarketplaceCategory } from '@prisma/client';

export interface AttributeField {
  /** Stored in `MarketplaceListingAttribute.key`. Never change one after launch. */
  key: string;
  label: string;
  type: 'text' | 'number' | 'select';
  /** Only for `type: 'select'`. */
  options?: readonly string[];
  unit?: string;
  /** Show as a browse filter, not just on the listing form. */
  filterable?: boolean;
  placeholder?: string;
}

const VEHICLE_FIELDS: AttributeField[] = [
  { key: 'make', label: 'Make', type: 'text', filterable: true, placeholder: 'e.g. Toyota' },
  { key: 'model', label: 'Model', type: 'text', placeholder: 'e.g. Corolla' },
  { key: 'year', label: 'Year', type: 'number', filterable: true, placeholder: 'e.g. 2018' },
  { key: 'mileage', label: 'Mileage', type: 'number', unit: 'km', filterable: true },
  {
    key: 'transmission',
    label: 'Transmission',
    type: 'select',
    options: ['Manual', 'Automatic'],
    filterable: true,
  },
  {
    key: 'fuelType',
    label: 'Fuel type',
    type: 'select',
    options: ['Petrol', 'Diesel', 'Hybrid', 'Electric', 'CNG', 'LPG'],
    filterable: true,
  },
  {
    key: 'bodyStyle',
    label: 'Body style',
    type: 'select',
    options: ['Sedan', 'Hatchback', 'SUV', 'Crossover', 'Coupe', 'Van', 'Pickup'],
  },
  { key: 'engineCapacity', label: 'Engine', type: 'text', unit: 'cc', placeholder: 'e.g. 1300' },
  { key: 'registeredIn', label: 'Registered in', type: 'text', placeholder: 'e.g. Lahore' },
];

const PROPERTY_FIELDS: AttributeField[] = [
  {
    key: 'listingType',
    label: 'For',
    type: 'select',
    options: ['Rent', 'Sale'],
    filterable: true,
  },
  { key: 'bedrooms', label: 'Bedrooms', type: 'number', filterable: true },
  { key: 'bathrooms', label: 'Bathrooms', type: 'number', filterable: true },
  { key: 'areaSize', label: 'Area', type: 'number', unit: 'sq ft', filterable: true },
  {
    key: 'furnishing',
    label: 'Furnishing',
    type: 'select',
    options: ['Unfurnished', 'Semi-furnished', 'Furnished'],
    filterable: true,
  },
  { key: 'floor', label: 'Floor', type: 'text', placeholder: 'e.g. 2nd' },
  { key: 'parking', label: 'Parking', type: 'select', options: ['Yes', 'No'] },
  { key: 'petsAllowed', label: 'Pets allowed', type: 'select', options: ['Yes', 'No'] },
];

const APPAREL_FIELDS: AttributeField[] = [
  { key: 'brand', label: 'Brand', type: 'text', filterable: true },
  {
    key: 'size',
    label: 'Size',
    type: 'select',
    options: ['XS', 'S', 'M', 'L', 'XL', 'XXL', 'Other'],
    filterable: true,
  },
  { key: 'colour', label: 'Colour', type: 'text' },
  {
    key: 'gender',
    label: 'Department',
    type: 'select',
    options: ['Men', 'Women', 'Unisex', 'Kids'],
    filterable: true,
  },
];

const ELECTRONICS_FIELDS: AttributeField[] = [
  { key: 'brand', label: 'Brand', type: 'text', filterable: true, placeholder: 'e.g. Samsung' },
  { key: 'model', label: 'Model', type: 'text' },
  { key: 'storage', label: 'Storage', type: 'text', placeholder: 'e.g. 128GB' },
  { key: 'colour', label: 'Colour', type: 'text' },
  {
    key: 'warranty',
    label: 'Warranty',
    type: 'select',
    options: ['No warranty', 'Under warranty', 'Expired'],
  },
  { key: 'accessories', label: 'Box & accessories', type: 'select', options: ['With box', 'Without box'] },
];

const GENERIC_BRAND_FIELDS: AttributeField[] = [
  { key: 'brand', label: 'Brand', type: 'text', filterable: true },
  { key: 'colour', label: 'Colour', type: 'text' },
];

export const MARKETPLACE_CATEGORY_FIELDS: Record<MarketplaceCategory, readonly AttributeField[]> = {
  VEHICLES: VEHICLE_FIELDS,
  PROPERTY_RENTALS: PROPERTY_FIELDS,
  APPAREL: APPAREL_FIELDS,
  ELECTRONICS: ELECTRONICS_FIELDS,
  HOME_GOODS: GENERIC_BRAND_FIELDS,
  HOBBIES: GENERIC_BRAND_FIELDS,
  FAMILY: GENERIC_BRAND_FIELDS,
  GARDEN_OUTDOOR: GENERIC_BRAND_FIELDS,
  SPORTS_OUTDOORS: GENERIC_BRAND_FIELDS,
  BOOKS_MEDIA: [
    { key: 'author', label: 'Author / Artist', type: 'text', filterable: true },
    { key: 'language', label: 'Language', type: 'select', options: ['English', 'Urdu', 'Arabic', 'Other'] },
    { key: 'format', label: 'Format', type: 'select', options: ['Paperback', 'Hardcover', 'Digital', 'Disc'] },
  ],
  TOYS_GAMES: [
    { key: 'brand', label: 'Brand', type: 'text', filterable: true },
    { key: 'ageRange', label: 'Age range', type: 'text', placeholder: 'e.g. 3-6 years' },
  ],
  PETS_SUPPLIES: [
    {
      key: 'petType',
      label: 'Pet type',
      type: 'select',
      options: ['Cat', 'Dog', 'Bird', 'Fish', 'Other'],
      filterable: true,
    },
    { key: 'brand', label: 'Brand', type: 'text' },
  ],
  FOOD: [
    { key: 'brand', label: 'Brand', type: 'text', filterable: true },
    {
      key: 'dietaryType',
      label: 'Dietary type',
      type: 'select',
      options: ['Halal', 'Vegetarian', 'Vegan', 'Gluten-free', 'Other'],
      filterable: true,
    },
  ],
  OTHER: [],
};

/** Every attribute key the API will persist, keyed by category, for cheap validation. */
export function allowedAttributeKeys(category: MarketplaceCategory): Set<string> {
  return new Set(MARKETPLACE_CATEGORY_FIELDS[category].map((field) => field.key));
}

/** The subset of a category's fields that browse exposes as filters. */
export function filterableFields(category: MarketplaceCategory): AttributeField[] {
  return MARKETPLACE_CATEGORY_FIELDS[category].filter((field) => field.filterable);
}

/** Human-readable label for an attribute key, for rendering a saved listing's spec table. */
export function attributeLabel(category: MarketplaceCategory, key: string): string {
  return MARKETPLACE_CATEGORY_FIELDS[category].find((field) => field.key === key)?.label ?? key;
}

/** Appends the unit (`120,000 km`) when the field defines one. */
export function formatAttributeValue(category: MarketplaceCategory, key: string, value: string): string {
  const unit = MARKETPLACE_CATEGORY_FIELDS[category].find((field) => field.key === key)?.unit;
  return unit ? `${value} ${unit}` : value;
}
