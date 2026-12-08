CREATE TABLE "UserActivation" (
    "userId" TEXT NOT NULL,
    "activatedAt" TIMESTAMP(3) NOT NULL,
    "actionType" TEXT NOT NULL,
    CONSTRAINT "UserActivation_pkey" PRIMARY KEY ("userId")
);

CREATE INDEX "UserActivation_activatedAt_idx" ON "UserActivation"("activatedAt");

ALTER TABLE "UserActivation" ADD CONSTRAINT "UserActivation_userId_fkey"
FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

CREATE TABLE "AnalyticsMetricTracking" (
    "metricKey" TEXT NOT NULL,
    "startedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "AnalyticsMetricTracking_pkey" PRIMARY KEY ("metricKey")
);
