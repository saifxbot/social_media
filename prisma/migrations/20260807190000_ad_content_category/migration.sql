-- Ad content-category declaration (Phase 0/4 Halal-compliance content policy)

CREATE TYPE "AdContentCategory" AS ENUM (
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
  'NON_HALAL_FOOD'
);

ALTER TABLE "AdCampaign" ADD COLUMN IF NOT EXISTS "contentCategory" "AdContentCategory" NOT NULL DEFAULT 'GENERAL';
