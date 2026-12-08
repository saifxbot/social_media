-- CreateTable
CREATE TABLE "UserContentMetrics" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "categoryAffinity7d" JSONB,
    "categoryAffinity30d" JSONB,
    "watchCompletionRate7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "watchCompletionRate30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "interactionDensity7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "interactionDensity30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "consumptionStyle" TEXT[] DEFAULT ARRAY[]::TEXT[],
    "creatorLoyalty7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "creatorLoyalty30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "topCreatorId" TEXT,
    "sessionIntent" TEXT,
    "sessionIntentDistribution" JSONB,
    "contentDiversityScore7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "contentDiversityScore30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discoveryRate7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "discoveryRate30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "skipRate7d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "skipRate30d" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "computedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "UserContentMetrics_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "UserContentMetrics_userId_key" ON "UserContentMetrics"("userId");

-- CreateIndex
CREATE INDEX "UserContentMetrics_userId_idx" ON "UserContentMetrics"("userId");

-- CreateIndex
CREATE INDEX "UserContentMetrics_computedAt_idx" ON "UserContentMetrics"("computedAt");

-- AddForeignKey
ALTER TABLE "UserContentMetrics" ADD CONSTRAINT "UserContentMetrics_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
