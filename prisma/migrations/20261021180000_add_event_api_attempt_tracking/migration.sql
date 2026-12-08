CREATE TABLE "EventApiAttempt" (
    "id" BIGSERIAL NOT NULL,
    "receivedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),
    "statusCode" INTEGER,

    CONSTRAINT "EventApiAttempt_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "EventApiAttempt_receivedAt_idx" ON "EventApiAttempt"("receivedAt");
