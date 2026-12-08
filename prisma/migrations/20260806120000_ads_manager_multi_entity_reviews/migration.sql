-- AlterEnum: AdSet review statuses
ALTER TYPE "AdSetStatus" ADD VALUE IF NOT EXISTS 'PENDING_REVIEW';
ALTER TYPE "AdSetStatus" ADD VALUE IF NOT EXISTS 'REJECTED';

-- AlterEnum: owner notification types for ad reviews
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_SET_APPROVED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_SET_REJECTED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_APPROVED';
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'AD_REJECTED';

-- CreateEnum
CREATE TYPE "AdReviewEntityType" AS ENUM ('AD_SET', 'AD');

-- CreateEnum
CREATE TYPE "AdReviewStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- CreateTable
CREATE TABLE "AdReviewRequest" (
    "id" TEXT NOT NULL,
    "entityType" "AdReviewEntityType" NOT NULL,
    "entityId" TEXT NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "advertiserId" TEXT NOT NULL,
    "status" "AdReviewStatus" NOT NULL DEFAULT 'PENDING',
    "summary" TEXT NOT NULL,
    "reason" TEXT,
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,

    CONSTRAINT "AdReviewRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "AdReviewRequest_status_submittedAt_idx" ON "AdReviewRequest"("status", "submittedAt");

-- CreateIndex
CREATE INDEX "AdReviewRequest_campaignId_idx" ON "AdReviewRequest"("campaignId");

-- CreateIndex
CREATE INDEX "AdReviewRequest_entityType_entityId_idx" ON "AdReviewRequest"("entityType", "entityId");

-- CreateIndex
CREATE INDEX "AdReviewRequest_advertiserId_idx" ON "AdReviewRequest"("advertiserId");
