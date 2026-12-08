-- CreateEnum
CREATE TYPE "MarketplacePaymentMethod" AS ENUM ('CASH');

-- CreateEnum
CREATE TYPE "MarketplaceOfferStatus" AS ENUM ('PENDING', 'ACCEPTED', 'DECLINED', 'COUNTERED', 'WITHDRAWN', 'EXPIRED');

-- CreateEnum
CREATE TYPE "MarketplaceDealStatus" AS ENUM ('RESERVED', 'COMPLETED', 'CANCELLED');

-- CreateEnum
CREATE TYPE "MarketplaceReviewRole" AS ENUM ('AS_SELLER', 'AS_BUYER');

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_OFFER_RECEIVED';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_OFFER_ACCEPTED';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_OFFER_DECLINED';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_OFFER_COUNTERED';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_ITEM_SOLD';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_LISTING_SAVED';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_PRICE_DROP';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_LISTING_EXPIRING';
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_REVIEW_RECEIVED';

-- AlterEnum
-- This migration adds more than one value to an enum.
-- With PostgreSQL versions 11 and earlier, this is not possible
-- in a single migration. This can be worked around by creating
-- multiple migrations, each migration adding only one value to
-- the enum.


ALTER TYPE "MarketplaceListingStatus" ADD VALUE 'DRAFT';
ALTER TYPE "MarketplaceListingStatus" ADD VALUE 'RESERVED';
ALTER TYPE "MarketplaceListingStatus" ADD VALUE 'EXPIRED';

-- AlterEnum
ALTER TYPE "RateLimitAction" ADD VALUE 'MARKETPLACE_OFFER';

-- AlterEnum
ALTER TYPE "ReportTargetType" ADD VALUE 'MARKETPLACE_LISTING';

-- AlterTable
ALTER TABLE "MarketplaceListing" ADD COLUMN     "expiresAt" TIMESTAMP(3),
ADD COLUMN     "isNegotiable" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN     "quantity" INTEGER NOT NULL DEFAULT 1,
ADD COLUMN     "reservedForId" TEXT,
ADD COLUMN     "subcategory" TEXT;

-- CreateTable
CREATE TABLE "MarketplaceListingAttribute" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,

    CONSTRAINT "MarketplaceListingAttribute_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceOffer" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "message" TEXT,
    "status" "MarketplaceOfferStatus" NOT NULL DEFAULT 'PENDING',
    "fromSellerSide" BOOLEAN NOT NULL DEFAULT false,
    "parentOfferId" INTEGER,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "respondedAt" TIMESTAMP(3),

    CONSTRAINT "MarketplaceOffer_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceDeal" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "agreedPrice" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'PKR',
    "paymentMethod" "MarketplacePaymentMethod" NOT NULL DEFAULT 'CASH',
    "status" "MarketplaceDealStatus" NOT NULL DEFAULT 'RESERVED',
    "offerId" INTEGER,
    "meetupNote" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "cancelledAt" TIMESTAMP(3),

    CONSTRAINT "MarketplaceDeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceReview" (
    "id" SERIAL NOT NULL,
    "dealId" INTEGER NOT NULL,
    "raterId" TEXT NOT NULL,
    "rateeId" TEXT NOT NULL,
    "role" "MarketplaceReviewRole" NOT NULL,
    "stars" INTEGER NOT NULL,
    "comment" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceReview_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceListingAttribute_key_value_idx" ON "MarketplaceListingAttribute"("key", "value");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceListingAttribute_listingId_key_key" ON "MarketplaceListingAttribute"("listingId", "key");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceOffer_parentOfferId_key" ON "MarketplaceOffer"("parentOfferId");

-- CreateIndex
CREATE INDEX "MarketplaceOffer_listingId_status_idx" ON "MarketplaceOffer"("listingId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceOffer_buyerId_status_idx" ON "MarketplaceOffer"("buyerId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceOffer_sellerId_status_idx" ON "MarketplaceOffer"("sellerId", "status");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceDeal_offerId_key" ON "MarketplaceDeal"("offerId");

-- CreateIndex
CREATE INDEX "MarketplaceDeal_buyerId_status_idx" ON "MarketplaceDeal"("buyerId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceDeal_sellerId_status_idx" ON "MarketplaceDeal"("sellerId", "status");

-- CreateIndex
CREATE INDEX "MarketplaceDeal_listingId_idx" ON "MarketplaceDeal"("listingId");

-- CreateIndex
CREATE INDEX "MarketplaceReview_rateeId_role_idx" ON "MarketplaceReview"("rateeId", "role");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceReview_dealId_raterId_key" ON "MarketplaceReview"("dealId", "raterId");

-- CreateIndex
CREATE INDEX "MarketplaceListing_status_expiresAt_idx" ON "MarketplaceListing"("status", "expiresAt");

-- CreateIndex
CREATE INDEX "MarketplaceListing_status_category_subcategory_idx" ON "MarketplaceListing"("status", "category", "subcategory");

-- AddForeignKey
ALTER TABLE "MarketplaceListing" ADD CONSTRAINT "MarketplaceListing_reservedForId_fkey" FOREIGN KEY ("reservedForId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListingAttribute" ADD CONSTRAINT "MarketplaceListingAttribute_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceOffer" ADD CONSTRAINT "MarketplaceOffer_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceOffer" ADD CONSTRAINT "MarketplaceOffer_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceOffer" ADD CONSTRAINT "MarketplaceOffer_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceOffer" ADD CONSTRAINT "MarketplaceOffer_parentOfferId_fkey" FOREIGN KEY ("parentOfferId") REFERENCES "MarketplaceOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceDeal" ADD CONSTRAINT "MarketplaceDeal_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceDeal" ADD CONSTRAINT "MarketplaceDeal_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceDeal" ADD CONSTRAINT "MarketplaceDeal_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceDeal" ADD CONSTRAINT "MarketplaceDeal_offerId_fkey" FOREIGN KEY ("offerId") REFERENCES "MarketplaceOffer"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReview" ADD CONSTRAINT "MarketplaceReview_dealId_fkey" FOREIGN KEY ("dealId") REFERENCES "MarketplaceDeal"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReview" ADD CONSTRAINT "MarketplaceReview_raterId_fkey" FOREIGN KEY ("raterId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceReview" ADD CONSTRAINT "MarketplaceReview_rateeId_fkey" FOREIGN KEY ("rateeId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
