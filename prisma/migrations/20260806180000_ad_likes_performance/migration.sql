-- Ad engagement signals for ranking + performance charts
ALTER TABLE "AdCreative" ADD COLUMN IF NOT EXISTS "likes" INTEGER NOT NULL DEFAULT 0;
ALTER TABLE "AdImpression" ADD COLUMN IF NOT EXISTS "liked" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "AdImpression" ADD COLUMN IF NOT EXISTS "likedAt" TIMESTAMP(3);
