CREATE TABLE "UserAtRiskDailySnapshot" (
    "date" DATE NOT NULL,
    "count" INTEGER NOT NULL,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "UserAtRiskDailySnapshot_pkey" PRIMARY KEY ("date"),
    CONSTRAINT "UserAtRiskDailySnapshot_count_check" CHECK ("count" >= 0)
);
