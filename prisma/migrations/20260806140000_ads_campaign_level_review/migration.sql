-- First-time submissions review as one CAMPAIGN package; later entity edits stay AD_SET/AD.
ALTER TYPE "AdReviewEntityType" ADD VALUE IF NOT EXISTS 'CAMPAIGN';

ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_CAMPAIGN_APPROVED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_CAMPAIGN_REJECTED';
