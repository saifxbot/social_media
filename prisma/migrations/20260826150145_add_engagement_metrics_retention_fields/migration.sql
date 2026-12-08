-- AlterTable
ALTER TABLE "UserEngagementMetrics"
  ADD COLUMN "sessionFrequency7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "sessionFrequency30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "medianTimeBetweenSessionsHours" DOUBLE PRECISION NOT NULL DEFAULT 0,
  ADD COLUMN "onboardingCompletionDays" INTEGER,
  ADD COLUMN "lastEventBeforeInactive" TEXT;
