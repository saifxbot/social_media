import { Blob } from 'buffer';
import { z } from 'zod';
import { MAX_MARKETPLACE_PRICE } from '@/lib/formatPrice';
import {
  SAVED_SEARCH_MAX_NAME_LENGTH,
  SAVED_SEARCH_MAX_QUERY_LENGTH,
} from '@/features/marketplace/savedSearch';

// Accept URLs, CDN paths, or blob URLs
const urlOrPathSchema = z.string().refine(
  (value) => {
    // Skip empty strings
    if (!value || value.trim() === '') return false;
    // Accept blob URLs (local preview)
    if (value.startsWith('blob:')) return true;
    // Accept full URLs
    if (value.startsWith('http://') || value.startsWith('https://')) return true;
    // Accept relative paths or CDN paths
    if (value.startsWith('/') || value.includes('/')) return true;
    return false;
  },
  { message: 'Invalid URL or path' },
);

// FormData stringifies everything, so numbers arrive as strings.
const numberFromFormData = z.preprocess((v) => (typeof v === 'string' ? Number(v) : v), z.number());

// Same, but an omitted or blank field becomes null rather than NaN.
const optionalNumberFromFormData = z.preprocess((v) => {
  if (v === undefined || v === null || v === '') return null;
  const parsed = typeof v === 'string' ? Number(v) : v;
  return typeof parsed === 'number' && Number.isFinite(parsed) ? parsed : null;
}, z.number().nullable());

export const marketplaceListingWriteSchema = z.object({
  title: z.string().min(1, { message: 'Title is required.' }).max(100),
  description: z.string().max(2000).optional(),
  price: numberFromFormData.pipe(
    z
      .number()
      .min(0, { message: 'Price must be 0 or more.' })
      .max(MAX_MARKETPLACE_PRICE, { message: `Price cannot exceed ${MAX_MARKETPLACE_PRICE.toLocaleString('en-US')}.` }),
  ),
  currency: z.string().max(10).default('PKR'),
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
  // Free-text leaf of the category tree. Cross-checked against the parent category by
  // `isValidSubcategory` once both values are known.
  subcategory: z.string().max(60).optional(),
  condition: z.enum(['NEW', 'LIKE_NEW', 'GOOD', 'FAIR']).default('GOOD'),
  quantity: z.preprocess(
    (v) => (v === undefined || v === null || v === '' ? 1 : typeof v === 'string' ? Number(v) : v),
    z.number().int().min(1).max(999),
  ),
  // FormData sends checkboxes as the string 'true'/'false'.
  isNegotiable: z.preprocess((v) => v === true || v === 'true', z.boolean()),
  // Publishing is the default; a draft is only visible to its seller.
  isDraft: z.preprocess((v) => v === true || v === 'true', z.boolean()),
  // JSON object of category-specific fields, e.g. `{"make":"Toyota","year":"2018"}`.
  // Unknown keys are dropped server-side against `allowedAttributeKeys(category)`.
  attributes: z
    .preprocess(
      (v) => {
        if (typeof v !== 'string' || v.trim() === '') return {};
        try {
          const parsed = JSON.parse(v);
          return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : {};
        } catch {
          return {};
        }
      },
      z.record(z.string(), z.union([z.string(), z.number()])),
    )
    .default({}),
  location: z.string().max(120).optional(),
  // Optional coordinates for `location`, captured from the browser's geolocation API.
  latitude: optionalNumberFromFormData.pipe(z.number().min(-90).max(90).nullable()),
  longitude: optionalNumberFromFormData.pipe(z.number().min(-180).max(180).nullable()),
  // `files` can be a single Blob/URL, or an array containing a mix of both.
  files: z
    .union([
      z.instanceof(Blob),
      urlOrPathSchema,
      z.array(z.instanceof(Blob)),
      z.array(urlOrPathSchema),
      z.array(z.union([z.instanceof(Blob), urlOrPathSchema])),
    ])
    .optional(),
});

/** Body of `POST /api/marketplace/:id/offers` — a buyer proposing a price. */
export const marketplaceOfferCreateSchema = z.object({
  amount: z.number().min(0, { message: 'Offer must be 0 or more.' }).max(MAX_MARKETPLACE_PRICE),
  message: z.string().max(500).optional(),
});

/**
 * Body of `PATCH /api/marketplace/offers/:offerId`.
 * `counterAmount` is required for — and only read by — the `counter` action.
 */
export const marketplaceOfferRespondSchema = z
  .object({
    action: z.enum(['accept', 'decline', 'counter', 'withdraw']),
    counterAmount: z.number().min(0).max(MAX_MARKETPLACE_PRICE).optional(),
    message: z.string().max(500).optional(),
  })
  .refine((data) => data.action !== 'counter' || typeof data.counterAmount === 'number', {
    message: 'A counter-offer needs an amount.',
    path: ['counterAmount'],
  });

/** Body of `POST /api/marketplace/:id/sold` — seller closing the sale with one buyer. */
export const marketplaceCompleteSaleSchema = z.object({
  buyerId: z.string().min(1, { message: 'Pick the buyer you sold to.' }),
  /** Falls back to the listing price when the seller sold without an offer. */
  agreedPrice: z.number().min(0).max(MAX_MARKETPLACE_PRICE).optional(),
  meetupNote: z.string().max(500).optional(),
});

/** Body of `POST /api/marketplace/deals/:dealId/review`. */
export const marketplaceReviewSchema = z.object({
  stars: z.number().int().min(1, { message: 'Pick 1 to 5 stars.' }).max(5),
  comment: z.string().max(1000).optional(),
});

/**
 * Body of `POST /api/marketplace/chats` — a buyer starting or resuming a listing thread.
 * `body` is required to create the row; without it the handler only looks up an existing chat.
 */
export const marketplaceChatCreateSchema = z.object({
  listingId: z.number().int().positive(),
  body: z.string().trim().min(1).max(2000).optional(),
});

/** Body of `POST /api/marketplace/chats/:chatId/messages`. */
export const marketplaceChatMessageSchema = z.object({
  body: z.string().trim().min(1, { message: 'Write a message first.' }).max(2000),
});

/** Body of `POST /api/marketplace/:id/report`. */
export const marketplaceReportSchema = z.object({
  reason: z.enum(['SPAM', 'HATE', 'HARASSMENT', 'SEXUAL', 'VIOLENCE', 'SCAM', 'COPYRIGHT', 'OTHER']),
  description: z.string().max(1000).optional(),
});

/**
 * Body of `POST /api/marketplace/saved-searches`. The query string is normalised (and
 * re-validated) server-side, so what arrives here is only checked for size — see
 * `src/features/marketplace/savedSearch.ts` for which filters actually survive.
 */
export const marketplaceSavedSearchCreateSchema = z.object({
  name: z.string().trim().min(1).max(SAVED_SEARCH_MAX_NAME_LENGTH).optional(),
  queryString: z.string().max(SAVED_SEARCH_MAX_QUERY_LENGTH),
  notify: z.boolean().optional(),
});

/** Body of `PATCH /api/marketplace/saved-searches/:id` — rename, or mute/unmute alerts. */
export const marketplaceSavedSearchUpdateSchema = z
  .object({
    name: z.string().trim().min(1).max(SAVED_SEARCH_MAX_NAME_LENGTH).optional(),
    notify: z.boolean().optional(),
  })
  .refine((body) => body.name !== undefined || body.notify !== undefined, {
    message: 'Nothing to update.',
  });
