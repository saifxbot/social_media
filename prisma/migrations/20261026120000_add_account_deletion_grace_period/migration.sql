-- 14-day recovery period for self-service account deletion
ALTER TYPE "DeletionJobStatus" ADD VALUE IF NOT EXISTS 'CANCELLED';

ALTER TABLE "UserDeletionJob" ADD COLUMN "scheduledFor" TIMESTAMP(3);
ALTER TABLE "UserDeletionJob" ADD COLUMN "cancelledAt" TIMESTAMP(3);

CREATE INDEX "UserDeletionJob_status_scheduledFor_idx" ON "UserDeletionJob"("status", "scheduledFor");
