-- Residence location (ISO country code + city) and onboarding interests.
ALTER TABLE "User" ADD COLUMN "country" TEXT,
ADD COLUMN "city" TEXT,
ADD COLUMN "locationSource" TEXT,
ADD COLUMN "interestsOnboardedAt" TIMESTAMP(3);

CREATE TABLE "UserInterest" (
    "userId" TEXT NOT NULL,
    "interestKey" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserInterest_pkey" PRIMARY KEY ("userId","interestKey")
);

CREATE INDEX "UserInterest_interestKey_idx" ON "UserInterest"("interestKey");

ALTER TABLE "UserInterest" ADD CONSTRAINT "UserInterest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
