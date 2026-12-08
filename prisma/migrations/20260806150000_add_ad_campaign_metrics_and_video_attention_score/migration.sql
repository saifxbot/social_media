-- These were added to schema.prisma (admin analytics dashboard) without ever
-- getting a migration, then briefly dropped from schema.prisma entirely during
-- the business-page/ads-manager rework. Restoring both in the schema and here
-- so the tables/columns the analytics routes query actually exist.

-- CreateTable
CREATE TABLE IF NOT EXISTS "AdCampaignMetrics" (
    "id" SERIAL NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "date" TIMESTAMP(3) NOT NULL,
    "impressions" INTEGER NOT NULL DEFAULT 0,
    "viewableImpressions" INTEGER NOT NULL DEFAULT 0,
    "viewabilityRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "clicks" INTEGER NOT NULL DEFAULT 0,
    "interactionRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "skipRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "frequencyFatigueScore" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "audienceSegmentMatchRate" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "adLoadImpact" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "conversions" INTEGER NOT NULL DEFAULT 0,
    "avgTimeToConversionHours" DOUBLE PRECISION NOT NULL DEFAULT 0,

    CONSTRAINT "AdCampaignMetrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "AdCampaignMetrics_campaignId_date_key" ON "AdCampaignMetrics"("campaignId", "date");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdCampaignMetrics_campaignId_idx" ON "AdCampaignMetrics"("campaignId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdCampaignMetrics_date_idx" ON "AdCampaignMetrics"("date");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "AdCampaignMetrics" ADD CONSTRAINT "AdCampaignMetrics_campaignId_fkey" FOREIGN KEY ("campaignId") REFERENCES "AdCampaign"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- AlterTable
ALTER TABLE "VideoScore" ADD COLUMN IF NOT EXISTS "attentionScore" DOUBLE PRECISION NOT NULL DEFAULT 0;
ALTER TABLE "VideoScore" ADD COLUMN IF NOT EXISTS "rpmCents" INTEGER NOT NULL DEFAULT 0;

-- CreateIndex
CREATE INDEX IF NOT EXISTS "VideoScore_attentionScore_idx" ON "VideoScore"("attentionScore");
