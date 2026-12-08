-- Ads platform expansion: conversions, auction bid, pacing, dayparting, audiences

CREATE TYPE "AdPacingType" AS ENUM ('STANDARD', 'EVEN');
CREATE TYPE "AdConversionEventType" AS ENUM ('LEAD', 'SIGNUP', 'PURCHASE', 'ADD_TO_CART', 'CUSTOM');
CREATE TYPE "CustomAudienceType" AS ENUM ('REMARKETING_CLICKERS', 'REMARKETING_VIEWERS', 'LOOKALIKE');

ALTER TABLE "AdSet" ADD COLUMN IF NOT EXISTS "bidAmount" DOUBLE PRECISION NOT NULL DEFAULT 1;
ALTER TABLE "AdSet" ADD COLUMN IF NOT EXISTS "pacingType" "AdPacingType" NOT NULL DEFAULT 'STANDARD';
ALTER TABLE "AdSet" ADD COLUMN IF NOT EXISTS "daypartHours" INTEGER[] DEFAULT ARRAY[]::INTEGER[];

ALTER TABLE "TargetingRule" ADD COLUMN IF NOT EXISTS "audienceIds" TEXT[] DEFAULT ARRAY[]::TEXT[];

ALTER TABLE "AdCreative" ADD COLUMN IF NOT EXISTS "conversions" INTEGER NOT NULL DEFAULT 0;

ALTER TABLE "AdImpression" ADD COLUMN IF NOT EXISTS "clickToken" TEXT;
CREATE UNIQUE INDEX IF NOT EXISTS "AdImpression_clickToken_key" ON "AdImpression"("clickToken");
CREATE INDEX IF NOT EXISTS "AdImpression_clickToken_idx" ON "AdImpression"("clickToken");

CREATE TABLE IF NOT EXISTS "AdConversion" (
  "id" TEXT NOT NULL,
  "campaignId" INTEGER NOT NULL,
  "creativeId" INTEGER,
  "adId" TEXT,
  "impressionId" INTEGER,
  "userId" TEXT,
  "eventType" "AdConversionEventType" NOT NULL DEFAULT 'CUSTOM',
  "eventName" TEXT,
  "value" DOUBLE PRECISION,
  "currency" TEXT,
  "pixelKey" TEXT,
  "metadata" JSONB,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdConversion_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "AdConversion_campaignId_createdAt_idx" ON "AdConversion"("campaignId", "createdAt");
CREATE INDEX IF NOT EXISTS "AdConversion_impressionId_idx" ON "AdConversion"("impressionId");
CREATE INDEX IF NOT EXISTS "AdConversion_pixelKey_createdAt_idx" ON "AdConversion"("pixelKey", "createdAt");
CREATE INDEX IF NOT EXISTS "AdConversion_eventType_idx" ON "AdConversion"("eventType");

ALTER TABLE "AdConversion" DROP CONSTRAINT IF EXISTS "AdConversion_impressionId_fkey";
ALTER TABLE "AdConversion"
  ADD CONSTRAINT "AdConversion_impressionId_fkey"
  FOREIGN KEY ("impressionId") REFERENCES "AdImpression"("id") ON DELETE SET NULL ON UPDATE CASCADE;

CREATE TABLE IF NOT EXISTS "AdPixel" (
  "id" TEXT NOT NULL,
  "advertiserId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "publicKey" TEXT NOT NULL,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "AdPixel_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX IF NOT EXISTS "AdPixel_publicKey_key" ON "AdPixel"("publicKey");
CREATE INDEX IF NOT EXISTS "AdPixel_advertiserId_idx" ON "AdPixel"("advertiserId");

CREATE TABLE IF NOT EXISTS "CustomAudience" (
  "id" TEXT NOT NULL,
  "advertiserId" TEXT NOT NULL,
  "name" TEXT NOT NULL,
  "type" "CustomAudienceType" NOT NULL,
  "sourceCampaignId" INTEGER,
  "seedAudienceId" TEXT,
  "sizeEstimate" INTEGER NOT NULL DEFAULT 0,
  "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
  CONSTRAINT "CustomAudience_pkey" PRIMARY KEY ("id")
);

CREATE INDEX IF NOT EXISTS "CustomAudience_advertiserId_idx" ON "CustomAudience"("advertiserId");
CREATE INDEX IF NOT EXISTS "CustomAudience_sourceCampaignId_idx" ON "CustomAudience"("sourceCampaignId");
