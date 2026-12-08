-- CreateTable
CREATE TABLE IF NOT EXISTS "AdvertiserMemberInvite" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "email" TEXT NOT NULL,
    "role" "AdvertiserMemberRole" NOT NULL,
    "token" TEXT NOT NULL,
    "invitedById" TEXT NOT NULL,
    "acceptedAt" TIMESTAMP(3),
    "revokedAt" TIMESTAMP(3),
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvertiserMemberInvite_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX IF NOT EXISTS "AdvertiserMemberInvite_token_key" ON "AdvertiserMemberInvite"("token");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdvertiserMemberInvite_accountId_email_idx" ON "AdvertiserMemberInvite"("accountId", "email");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdvertiserMemberInvite_token_idx" ON "AdvertiserMemberInvite"("token");

-- CreateIndex
CREATE INDEX IF NOT EXISTS "AdvertiserMemberInvite_email_idx" ON "AdvertiserMemberInvite"("email");

-- AddForeignKey
DO $$ BEGIN
  ALTER TABLE "AdvertiserMemberInvite" ADD CONSTRAINT "AdvertiserMemberInvite_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "AdvertiserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;
