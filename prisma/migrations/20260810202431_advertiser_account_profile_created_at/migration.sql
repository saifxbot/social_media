-- AlterTable
ALTER TABLE "AdvertiserAccount" ADD COLUMN     "profileCreatedAt" TIMESTAMP(3);

-- Backfill: treat accounts that already went through submission/review, or already have
-- profile fields beyond the auto-seeded businessName/contactEmail, as already "created".
UPDATE "AdvertiserAccount" a
SET "profileCreatedAt" = a."createdAt"
WHERE a.status <> 'DRAFT'
   OR a.website IS NOT NULL
   OR a.country IS NOT NULL
   OR a.category IS NOT NULL
   OR a."contactPhone" IS NOT NULL
   OR EXISTS (SELECT 1 FROM "AdvertiserVerification" v WHERE v."accountId" = a.id);
