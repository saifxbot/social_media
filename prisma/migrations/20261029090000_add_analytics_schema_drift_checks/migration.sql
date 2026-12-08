CREATE TABLE "AnalyticsSchemaDriftCheck" (
    "id" TEXT NOT NULL,
    "checkedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "baselineVersion" TEXT NOT NULL,
    "clickhouseAvailable" BOOLEAN NOT NULL,
    "kafkaAvailable" BOOLEAN NOT NULL,
    "kafkaMessagesChecked" INTEGER NOT NULL,
    CONSTRAINT "AnalyticsSchemaDriftCheck_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "AnalyticsSchemaDriftCheck_kafkaMessagesChecked_check" CHECK ("kafkaMessagesChecked" >= 0)
);

CREATE TABLE "AnalyticsSchemaDriftFinding" (
    "id" TEXT NOT NULL,
    "checkId" TEXT NOT NULL,
    "source" TEXT NOT NULL,
    "fingerprint" TEXT NOT NULL,
    "detail" TEXT NOT NULL,
    CONSTRAINT "AnalyticsSchemaDriftFinding_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AnalyticsSchemaDriftCheck_checkedAt_idx" ON "AnalyticsSchemaDriftCheck"("checkedAt");
CREATE INDEX "AnalyticsSchemaDriftCheck_baselineVersion_checkedAt_idx" ON "AnalyticsSchemaDriftCheck"("baselineVersion", "checkedAt");
CREATE UNIQUE INDEX "AnalyticsSchemaDriftFinding_checkId_fingerprint_key" ON "AnalyticsSchemaDriftFinding"("checkId", "fingerprint");
CREATE INDEX "AnalyticsSchemaDriftFinding_source_fingerprint_idx" ON "AnalyticsSchemaDriftFinding"("source", "fingerprint");

ALTER TABLE "AnalyticsSchemaDriftFinding" ADD CONSTRAINT "AnalyticsSchemaDriftFinding_checkId_fkey"
    FOREIGN KEY ("checkId") REFERENCES "AnalyticsSchemaDriftCheck"("id") ON DELETE CASCADE ON UPDATE CASCADE;
