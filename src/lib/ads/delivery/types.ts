import type { AdCampaignObjective, AdCreativeType, AdPacingType, Gender } from '@prisma/client';

export type AdPlacement = 'feed' | 'sidebar' | 'videos';

export type ViewerTargetingProfile = {
  userId: string;
  age: number | null;
  gender: Gender | null;
  /** Free-text address / location from the user profile. */
  address: string | null;
  /** From UserSegment.preferredCategories when available. */
  interests: string[];
};

export type EligibleAdCandidate = {
  adId: string;
  adSetId: string;
  campaignId: number;
  creativeId: number;
  objective: AdCampaignObjective;
  dailyBudget: number;
  currency: string;
  spent: number;
  budget: number;
  bidAmount: number;
  pacingType: AdPacingType;
  daypartHours: number[];
  startDate: Date;
  endDate: Date | null;
  creativeType: AdCreativeType;
  headline: string;
  description: string | null;
  ctaText: string;
  ctaUrl: string;
  imageUrl: string | null;
  videoUrl: string | null;
  targeting: {
    ageMin: number | null;
    ageMax: number | null;
    genders: Gender[];
    locations: string[];
    interests: string[];
    audienceIds: string[];
  } | null;
  recentImpressionsForUser: number;
  creativeImpressions: number;
  creativeClicks: number;
  creativeLikes: number;
  creativeConversions: number;
};

export type ServedAd = {
  adId: string;
  adSetId: string;
  campaignId: number;
  creativeId: number;
  objective: AdCampaignObjective;
  creativeType: AdCreativeType;
  headline: string;
  description: string | null;
  ctaText: string;
  ctaUrl: string;
  mediaUrl: string | null;
  advertiserId: string | null;
  advertiserName: string | null;
  advertiserUsername: string | null;
  advertiserProfilePhoto: string | null;
  commentCount: number;
  score: number;
  clearingPrice?: number;
  clickToken?: string;
};
