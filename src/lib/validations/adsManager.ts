import { z } from 'zod';

// FormData stringifies everything, so numbers arrive as strings.
const numberFromFormData = z.preprocess((v) => (typeof v === 'string' ? Number(v) : v), z.number());

const optionalDateFromFormData = z.preprocess(
  (v) => (v === undefined || v === null || v === '' ? null : v),
  z.string().datetime({ offset: true }).nullable().or(z.string().nullable()),
);

/** A JSON-array-of-strings field submitted as one FormData string entry. */
const stringArrayFromFormData = z
  .preprocess((v) => {
    if (typeof v !== 'string' || v.trim() === '') return [];
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed) ? parsed.filter((item) => typeof item === 'string') : [];
    } catch {
      return [];
    }
  }, z.array(z.string()))
  .default([]);

/**
 * Next.js FormData files are undici `File`s — not always `instanceof buffer.Blob`.
 * Accept any blob-like upload or an existing CDN path/URL string.
 */
const fileFromFormData = z.custom<Blob | string>(
  (value) => {
    if (typeof value === 'string') return value.length > 0;
    return (
      typeof value === 'object' &&
      value !== null &&
      typeof (value as Blob).arrayBuffer === 'function' &&
      typeof (value as Blob).type === 'string'
    );
  },
  { message: 'Invalid file upload' },
);

/** A JSON-array-of-numbers field submitted as one FormData string entry. */
const numberArrayFromFormData = z
  .preprocess((v) => {
    if (typeof v !== 'string' || v.trim() === '') return [];
    try {
      const parsed = JSON.parse(v);
      return Array.isArray(parsed)
        ? parsed.map((item) => Number(item)).filter((n) => Number.isFinite(n))
        : [];
    } catch {
      return [];
    }
  }, z.array(z.number()))
  .default([]);

/** All declarable content categories, in the order shown in the wizard. */
export const AD_CONTENT_CATEGORIES = [
  'GENERAL',
  'FINANCIAL_SERVICES',
  'HEALTH_WELLNESS',
  'CHARITY_FUNDRAISING',
  'MATRIMONIAL_FAMILY',
  'EMPLOYMENT',
  'ALCOHOL',
  'GAMBLING',
  'INTEREST_BASED_FINANCE',
  'ADULT_CONTENT',
  'NON_HALAL_FOOD',
] as const;

/**
 * Categories that can never be submitted (Phase 0/4 Halal-compliance content policy —
 * see docs/ADS_MANAGER_NEXT_STEPS.md). Single source of truth shared by this server-side
 * refine and the wizard's client-side gate (ObjectiveStep / campaignForm.ts) so the two
 * never drift apart.
 */
export const PROHIBITED_AD_CONTENT_CATEGORIES = [
  'ALCOHOL',
  'GAMBLING',
  'INTEREST_BASED_FINANCE',
  'ADULT_CONTENT',
  'NON_HALAL_FOOD',
] as const satisfies readonly (typeof AD_CONTENT_CATEGORIES)[number][];

const contentCategorySchema = z
  .enum(AD_CONTENT_CATEGORIES)
  .default('GENERAL')
  .refine(
    (category) => !(PROHIBITED_AD_CONTENT_CATEGORIES as readonly string[]).includes(category),
    { message: "This content category isn't permitted on Amanah — see the content guidelines" },
  );

/**
 * Full create payload for a new campaign with its first ad set + ad.
 * Additional ad sets/ads are created via dedicated endpoints after create.
 */
export const adCampaignWriteSchema = z.object({
  name: z.string().min(1, 'Campaign name is required').max(100),
  objective: z.enum(['AWARENESS', 'TRAFFIC', 'ENGAGEMENT']),
  contentCategory: contentCategorySchema,

  adSetName: z.string().min(1, 'Ad set name is required').max(100),
  dailyBudget: numberFromFormData.pipe(z.number().min(1, 'Daily budget must be at least 1')),
  /** Optional lifetime campaign cap. 0 / empty = unlimited (daily budget still applies). */
  lifetimeBudget: z.preprocess((v) => {
    if (v === undefined || v === null || v === '') return 0;
    const n = typeof v === 'string' ? Number(v) : v;
    return Number.isFinite(n) ? n : 0;
  }, z.number().min(0).default(0)),
  currency: z.string().max(10).default('USD'),
  bidAmount: numberFromFormData.pipe(z.number().min(0.01)).optional().default(1),
  pacingType: z.enum(['STANDARD', 'EVEN']).optional().default('STANDARD'),
  daypartHours: numberArrayFromFormData,
  startDate: z.string().min(1, 'Start date is required'),
  endDate: optionalDateFromFormData,

  ageMin: numberFromFormData.pipe(z.number().int().min(13).max(100)),
  ageMax: numberFromFormData.pipe(z.number().int().min(13).max(100)),
  genders: stringArrayFromFormData.pipe(z.array(z.enum(['MALE', 'FEMALE']))),
  locations: stringArrayFromFormData,
  interests: stringArrayFromFormData,
  audienceIds: stringArrayFromFormData,

  adName: z.string().min(1, 'Ad name is required').max(100),
  creativeType: z.enum(['IMAGE_BANNER', 'VIDEO_AD']),
  headline: z.string().min(1, 'Headline is required').max(100),
  description: z.string().max(500).optional(),
  ctaText: z.string().min(1, 'Call-to-action text is required').max(30),
  ctaUrl: z.string().url('Enter a valid URL'),

  file: fileFromFormData.optional(),
  isDraft: z.preprocess((v) => v === undefined || v === true || v === 'true', z.boolean()),
});

/** Create / update an ad set (budget, schedule, targeting) under a campaign. */
export const adSetWriteSchema = z.object({
  name: z.string().min(1, 'Ad set name is required').max(100),
  dailyBudget: numberFromFormData.pipe(z.number().min(1, 'Daily budget must be at least 1')),
  currency: z.string().max(10).default('USD'),
  bidAmount: numberFromFormData.pipe(z.number().min(0.01)).optional().default(1),
  pacingType: z.enum(['STANDARD', 'EVEN']).optional().default('STANDARD'),
  daypartHours: numberArrayFromFormData,
  startDate: z.string().min(1, 'Start date is required'),
  endDate: optionalDateFromFormData,
  ageMin: numberFromFormData.pipe(z.number().int().min(13).max(100)),
  ageMax: numberFromFormData.pipe(z.number().int().min(13).max(100)),
  genders: stringArrayFromFormData.pipe(z.array(z.enum(['MALE', 'FEMALE']))),
  locations: stringArrayFromFormData,
  interests: stringArrayFromFormData,
  audienceIds: stringArrayFromFormData,
});

/** Create / update an ad + creative under an ad set. */
export const adWriteSchema = z.object({
  name: z.string().min(1, 'Ad name is required').max(100),
  creativeType: z.enum(['IMAGE_BANNER', 'VIDEO_AD']),
  headline: z.string().min(1, 'Headline is required').max(100),
  description: z.string().max(500).optional(),
  ctaText: z.string().min(1, 'Call-to-action text is required').max(30),
  ctaUrl: z.string().url('Enter a valid URL'),
  file: fileFromFormData.optional(),
});
