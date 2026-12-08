-- CreateTable
CREATE TABLE IF NOT EXISTS "AdComment" (
    "id" SERIAL NOT NULL,
    "adId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "content" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdComment_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE IF NOT EXISTS "AdHide" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "adId" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdHide_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdComment_adId_createdAt_idx" ON "AdComment"("adId", "createdAt");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdComment_userId_idx" ON "AdComment"("userId");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdHide_userId_idx" ON "AdHide"("userId");

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "AdHide_userId_adId_key" ON "AdHide"("userId", "adId");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "AdComment" ADD CONSTRAINT "AdComment_adId_fkey" FOREIGN KEY ("adId") REFERENCES "Ad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AdComment" ADD CONSTRAINT "AdComment_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AdHide" ADD CONSTRAINT "AdHide_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

DO $$ BEGIN
  ALTER TABLE "AdHide" ADD CONSTRAINT "AdHide_adId_fkey" FOREIGN KEY ("adId") REFERENCES "Ad"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
