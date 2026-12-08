-- AlterEnum
ALTER TYPE "RateLimitAction" ADD VALUE 'MARKETPLACE_MESSAGE';

-- CreateTable
CREATE TABLE "MarketplaceChat" (
    "id" SERIAL NOT NULL,
    "listingId" INTEGER NOT NULL,
    "buyerId" TEXT NOT NULL,
    "sellerId" TEXT NOT NULL,
    "lastMessageAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "buyerArchived" BOOLEAN NOT NULL DEFAULT false,
    "sellerArchived" BOOLEAN NOT NULL DEFAULT false,
    "buyerReadAt" TIMESTAMP(3),
    "sellerReadAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceChat_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "MarketplaceChatMessage" (
    "id" SERIAL NOT NULL,
    "chatId" INTEGER NOT NULL,
    "senderId" TEXT NOT NULL,
    "body" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "MarketplaceChatMessage_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "MarketplaceChat_buyerId_lastMessageAt_idx" ON "MarketplaceChat"("buyerId", "lastMessageAt");

-- CreateIndex
CREATE INDEX "MarketplaceChat_sellerId_lastMessageAt_idx" ON "MarketplaceChat"("sellerId", "lastMessageAt");

-- CreateIndex
CREATE UNIQUE INDEX "MarketplaceChat_listingId_buyerId_key" ON "MarketplaceChat"("listingId", "buyerId");

-- CreateIndex
CREATE INDEX "MarketplaceChatMessage_chatId_createdAt_idx" ON "MarketplaceChatMessage"("chatId", "createdAt");

-- AddForeignKey
ALTER TABLE "MarketplaceChat" ADD CONSTRAINT "MarketplaceChat_listingId_fkey" FOREIGN KEY ("listingId") REFERENCES "MarketplaceListing"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceChat" ADD CONSTRAINT "MarketplaceChat_buyerId_fkey" FOREIGN KEY ("buyerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceChat" ADD CONSTRAINT "MarketplaceChat_sellerId_fkey" FOREIGN KEY ("sellerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceChatMessage" ADD CONSTRAINT "MarketplaceChatMessage_chatId_fkey" FOREIGN KEY ("chatId") REFERENCES "MarketplaceChat"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "MarketplaceChatMessage" ADD CONSTRAINT "MarketplaceChatMessage_senderId_fkey" FOREIGN KEY ("senderId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
