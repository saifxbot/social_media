-- Business pages: BusinessPage + follows, posts stored on unified Post table.
-- Drops abandoned dev-only BusinessPagePost table if it exists (never shipped to prod).

DROP TABLE IF EXISTS "BusinessPagePost";

-- CreateTable
CREATE TABLE IF NOT EXISTS "BusinessPage" (
    "id" TEXT NOT NULL,
    "ownerId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "category" TEXT NOT NULL,
    "about" TEXT,
    "bio" TEXT,
    "logo" TEXT,
    "coverPhoto" TEXT,
    "status" TEXT NOT NULL DEFAULT 'PENDING',
    "rejectionReason" TEXT,
    "address" TEXT,
    "location" TEXT,
    "phone" TEXT,
    "website" TEXT,
    "openHours" TEXT,
    "actionButton" TEXT DEFAULT 'Send Message',
    "actionDestination" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "halalCertified" BOOLEAN NOT NULL DEFAULT false,
    "halalCertificateNo" TEXT,
    "halalValidUntil" TIMESTAMP(3),
    "ourValues" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "followersCount" INTEGER NOT NULL DEFAULT 0,
    "viewsCount" INTEGER NOT NULL DEFAULT 0,

    CONSTRAINT "BusinessPage_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "BusinessPageFollow" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "pageId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "BusinessPageFollow_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "BusinessPageFollow_userId_pageId_key" ON "BusinessPageFollow"("userId", "pageId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "BusinessPage" ADD CONSTRAINT "BusinessPage_ownerId_fkey" FOREIGN KEY ("ownerId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessPageFollow" ADD CONSTRAINT "BusinessPageFollow_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "BusinessPageFollow" ADD CONSTRAINT "BusinessPageFollow_pageId_fkey" FOREIGN KEY ("pageId") REFERENCES "BusinessPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;

-- Link posts to business pages (unified Post table)
ALTER TABLE "Post" ADD COLUMN IF NOT EXISTS "businessPageId" TEXT;

CREATE INDEX IF NOT EXISTS "Post_businessPageId_idx" ON "Post"("businessPageId");

DO $$ BEGIN
  ALTER TABLE "Post" ADD CONSTRAINT "Post_businessPageId_fkey" FOREIGN KEY ("businessPageId") REFERENCES "BusinessPage"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION
  WHEN duplicate_object THEN NULL;
END $$;
