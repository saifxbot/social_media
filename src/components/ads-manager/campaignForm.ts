import { z } from 'zod';
import { AD_CONTENT_CATEGORIES, PROHIBITED_AD_CONTENT_CATEGORIES } from '@/lib/validations/adsManager';

/**
 * Placeholder only — CampaignWizard force-overwrites this with the advertiser's
 * actual wallet currency as soon as /api/ads-manager/account loads, and the
 * server ignores any client-submitted currency (wallet is canonical). Must NOT
 * reuse DEFAULT_MARKETPLACE_CURRENCY ('PKR') here: that caused campaigns to be
 * persisted with a currency that didn't match the wallet's ('USD' by default),
 * which silently blocked ad delivery once eligibility.ts started requiring an
 * exact currency match.
 */
const DEFAULT_ADS_CURRENCY = 'USD';

/** MVP objective set — see prisma schema `AdCampaignObjective` and the ads roadmap doc Section 3. */
export const CAMPAIGN_OBJECTIVE_OPTIONS = [
  {
    value: 'AWARENESS',
    labelKey: 'objectiveAwareness',
    descriptionKey: 'objectiveAwarenessDesc',
  },
  {
    value: 'TRAFFIC',
    labelKey: 'objectiveTraffic',
    descriptionKey: 'objectiveTrafficDesc',
  },
  {
    value: 'ENGAGEMENT',
    labelKey: 'objectiveEngagement',
    descriptionKey: 'objectiveEngagementDesc',
  },
] as const;

/**
 * Content-category declaration — Amanah's Halal-compliance content policy (roadmap doc
 * Phase 0/4), styled after Facebook's Special Ad Categories declaration screen. Unlike
 * Facebook's categories (which restrict targeting for US anti-discrimination law),
 * `prohibited` categories here are blocked from submission entirely — enforced both here
 * (isStepValid gate) and server-side by `PROHIBITED_AD_CONTENT_CATEGORIES`.
 */
export const AD_CONTENT_CATEGORY_OPTIONS: {
  value: (typeof AD_CONTENT_CATEGORIES)[number];
  labelKey: string;
  descriptionKey: string;
  prohibited: boolean;
}[] = [
  {
    value: 'GENERAL',
    labelKey: 'contentGeneral',
    descriptionKey: 'contentGeneralDesc',
    prohibited: false,
  },
  {
    value: 'FINANCIAL_SERVICES',
    labelKey: 'contentFinancial',
    descriptionKey: 'contentFinancialDesc',
    prohibited: false,
  },
  {
    value: 'HEALTH_WELLNESS',
    labelKey: 'contentHealth',
    descriptionKey: 'contentHealthDesc',
    prohibited: false,
  },
  {
    value: 'CHARITY_FUNDRAISING',
    labelKey: 'contentCharity',
    descriptionKey: 'contentCharityDesc',
    prohibited: false,
  },
  {
    value: 'MATRIMONIAL_FAMILY',
    labelKey: 'contentMatrimonial',
    descriptionKey: 'contentMatrimonialDesc',
    prohibited: false,
  },
  {
    value: 'EMPLOYMENT',
    labelKey: 'contentEmployment',
    descriptionKey: 'contentEmploymentDesc',
    prohibited: false,
  },
  {
    value: 'ALCOHOL',
    labelKey: 'contentAlcohol',
    descriptionKey: 'notPermitted',
    prohibited: true,
  },
  {
    value: 'GAMBLING',
    labelKey: 'contentGambling',
    descriptionKey: 'notPermitted',
    prohibited: true,
  },
  {
    value: 'INTEREST_BASED_FINANCE',
    labelKey: 'contentRiba',
    descriptionKey: 'notPermitted',
    prohibited: true,
  },
  {
    value: 'ADULT_CONTENT',
    labelKey: 'contentAdult',
    descriptionKey: 'notPermitted',
    prohibited: true,
  },
  {
    value: 'NON_HALAL_FOOD',
    labelKey: 'contentNonHalal',
    descriptionKey: 'notPermitted',
    prohibited: true,
  },
];

export function isProhibitedAdContentCategory(category: string): boolean {
  return (PROHIBITED_AD_CONTENT_CATEGORIES as readonly string[]).includes(category);
}

export const AD_CREATIVE_TYPE_OPTIONS = [
  { value: 'IMAGE_BANNER', labelKey: 'creativeImage' },
  { value: 'VIDEO_AD', labelKey: 'creativeVideo' },
] as const;

export const GENDER_OPTIONS = [
  { value: 'MALE', labelKey: 'genderMen' },
  { value: 'FEMALE', labelKey: 'genderWomen' },
] as const;

export const campaignFormSchema = z.object({
  // Step 1 — objective
  name: z.string().min(1, 'Campaign name is required').max(100, 'Campaign name must be 100 characters or fewer'),
  objective: z.enum(['AWARENESS', 'TRAFFIC', 'ENGAGEMENT']),
  contentCategory: z.enum(AD_CONTENT_CATEGORIES).default('GENERAL'),

  // Step 2 — ad set: budget & schedule
  adSetName: z.string().min(1, 'Ad set name is required').max(100),
  dailyBudget: z.number().min(1, 'Daily budget must be at least 1'),
  /** 0 = no lifetime cap (Facebook-style optional lifetime budget). */
  lifetimeBudget: z.number().min(0).default(0),
  currency: z.string().min(1).max(10).default(DEFAULT_ADS_CURRENCY),
  /** Manual bid for simplified auction. */
  bidAmount: z.number().min(0.01).default(1),
  pacingType: z.enum(['STANDARD', 'EVEN']).default('STANDARD'),
  /** Hours 0–23; empty = all day. */
  daypartHours: z.array(z.number().int().min(0).max(23)).default([]),
  startDate: z.string().min(1, 'Start date is required'),
  // '' means no end date (runs continuously).
  endDate: z.string().default(''),

  // Step 3 — targeting
  ageMin: z.number().int().min(13).max(100).default(18),
  ageMax: z.number().int().min(13).max(100).default(65),
  /** Empty array means "all genders". */
  genders: z.array(z.enum(['MALE', 'FEMALE'])).default([]),
  locations: z.array(z.string()).default([]),
  interests: z.array(z.string()).default([]),
  audienceIds: z.array(z.string()).default([]),

  // Step 4 — creative
  adName: z.string().min(1, 'Ad name is required').max(100),
  creativeType: z.enum(['IMAGE_BANNER', 'VIDEO_AD']).default('IMAGE_BANNER'),
  headline: z.string().min(1, 'Headline is required').max(100),
  description: z.string().max(500).default(''),
  ctaText: z.string().min(1, 'Call-to-action text is required').max(30),
  ctaUrl: z.string().min(1, 'Destination link is required').url('Enter a valid URL'),
  /** Blob URL preview until submit, same pattern as marketplace listing photos. */
  mediaUrl: z.string().min(1, 'Add an image or video'),
});

export type CampaignFormValues = z.infer<typeof campaignFormSchema> & {
  /** Original File kept for upload so MIME type/filename survive submit. */
  mediaFile?: File | null;
};

export const defaultCampaignFormValues: CampaignFormValues = {
  name: '',
  objective: 'AWARENESS',
  contentCategory: 'GENERAL',
  adSetName: '',
  dailyBudget: 0,
  lifetimeBudget: 0,
  currency: DEFAULT_ADS_CURRENCY,
  bidAmount: 1,
  pacingType: 'STANDARD',
  daypartHours: [],
  startDate: '',
  endDate: '',
  ageMin: 18,
  ageMax: 65,
  genders: [],
  locations: [],
  interests: [],
  audienceIds: [],
  adName: '',
  creativeType: 'IMAGE_BANNER',
  headline: '',
  description: '',
  ctaText: '',
  ctaUrl: '',
  mediaUrl: '',
  mediaFile: null,
};

export const CAMPAIGN_WIZARD_STEPS = [
  { key: 'objective', titleKey: 'stepObjective' },
  { key: 'budget', titleKey: 'stepBudget' },
  { key: 'targeting', titleKey: 'stepAudience' },
  { key: 'creative', titleKey: 'stepCreative' },
  { key: 'review', titleKey: 'stepReview' },
] as const;

export type CampaignWizardStepKey = (typeof CAMPAIGN_WIZARD_STEPS)[number]['key'];
