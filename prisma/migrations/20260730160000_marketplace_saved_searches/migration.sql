-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_SAVED_SEARCH_MATCH';

-- CreateTable
CREATE TABLE "MarketplaceSavedSearch" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "queryString" TEXT NOT NULL,
    "notify" BOOLEAN NOT NULL DEFAULT true,
    "lastCheckedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "lastOpenedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceSavedSearch_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceSavedSearch_userId_createdAt_idx" ON "MarketplaceSavedSearch"("userId", "createdAt");

-- CreateIndex
CREATE INDEX "MarketplaceSavedSearch_notify_lastCheckedAt_idx" ON "MarketplaceSavedSearch"("notify", "lastCheckedAt");

-- AddForeignKey
ALTER TABLE "MarketplaceSavedSearch" ADD CONSTRAINT "MarketplaceSavedSearch_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
