CREATE TABLE "AnalyticsJobCompletion" (
    "jobKey" TEXT NOT NULL,
    "dataThrough" TIMESTAMP(3) NOT NULL,
    "completedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnalyticsJobCompletion_pkey" PRIMARY KEY ("jobKey", "dataThrough")
);

CREATE INDEX "AnalyticsJobCompletion_jobKey_dataThrough_idx"
ON "AnalyticsJobCompletion"("jobKey", "dataThrough" DESC);
