-- AlterTable
ALTER TABLE "MarketplaceListing" ADD COLUMN     "latitude" DOUBLE PRECISION,
ADD COLUMN     "longitude" DOUBLE PRECISION,
ALTER COLUMN "currency" SET DEFAULT 'PKR';

-- CreateTable
CREATE TABLE "MarketplaceListingView" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "userId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceListingView_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceListingView_listingId_idx" ON "MarketplaceListingView"("listingId");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceListingView_listingId_userId_key" ON "MarketplaceListingView"("listingId", "userId");

-- CreateIndex
CREATE INDEX "MarketplaceListing_status_price_idx" ON "MarketplaceListing"("status", "price");

-- CreateIndex
CREATE INDEX "MarketplaceListing_status_latitude_longitude_idx" ON "MarketplaceListing"("status", "latitude", "longitude");

-- AddForeignKey
ALTER TABLE "MarketplaceListingView" ADD CONSTRAINT "MarketplaceListingView_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceListingView" ADD CONSTRAINT "MarketplaceListingView_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
