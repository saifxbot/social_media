-- CreateEnum
CREATE TYPE "ModerationCaseStatus" AS ENUM ('NEW', 'UNDER_REVIEW', 'ACTION_TAKEN', 'NO_VIOLATION', 'ESCALATED', 'APPEALED', 'CLOSED');

-- CreateEnum
CREATE TYPE "AppealStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED', 'SUBMITTED', 'UNDER_REVIEW', 'UPHELD', 'MODIFIED', 'REVERSED', 'CLOSED');

-- CreateEnum
CREATE TYPE "DeletionJobStatus" AS ENUM ('PENDING', 'PROCESSING', 'COMPLETED', 'FAILED');

-- CreateEnum
CREATE TYPE "NotificationStatus" AS ENUM ('CREATED', 'QUEUED', 'DELIVERED', 'FAILED');

-- Replace AdminRole lowercase values with the Prisma schema values.
CREATE TYPE "AdminRole_new" AS ENUM ('SUPER_ADMIN', 'MODERATOR', 'SUPPORT_AGENT', 'OPERATIONS_ADMIN', 'ANALYST_AUDITOR');

ALTER TABLE "AdminUser" ALTER COLUMN "role" TYPE "AdminRole_new" USING (
  CASE "role"::text
    WHEN 'super_admin' THEN 'SUPER_ADMIN'
    WHEN 'moderator' THEN 'MODERATOR'
    WHEN 'support_agent' THEN 'SUPPORT_AGENT'
    WHEN 'operations_admin' THEN 'OPERATIONS_ADMIN'
    WHEN 'analyst' THEN 'ANALYST_AUDITOR'
    ELSE "role"::text
  END
)::"AdminRole_new";

ALTER TYPE "AdminRole" RENAME TO "AdminRole_old";
ALTER TYPE "AdminRole_new" RENAME TO "AdminRole";
DROP TYPE "AdminRole_old";

-- Keep existing AdminUser sessions; Prisma now maps that table to AdminUserSession.
ALTER TABLE "AdminSession" RENAME TO "AdminUserSession";
ALTER INDEX "AdminSession_pkey" RENAME TO "AdminUserSession_pkey";
ALTER INDEX "AdminSession_token_key" RENAME TO "AdminUserSession_token_key";
ALTER TABLE "AdminUserSession" RENAME CONSTRAINT "AdminSession_adminUserId_fkey" TO "AdminUserSession_adminUserId_fkey";

-- AlterTable
ALTER TABLE "User" ADD COLUMN "adminRole" "AdminRole",
ADD COLUMN "deletedAt" TIMESTAMP(3),
ADD COLUMN "disabledAt" TIMESTAMP(3),
ADD COLUMN "isMfaEnabled" BOOLEAN NOT NULL DEFAULT false,
ADD COLUMN "mfaSecret" TEXT,
ADD COLUMN "moderationNote" TEXT,
ADD COLUMN "restrictedUntil" TIMESTAMP(3);

-- AlterTable
ALTER TABLE "Report" ADD COLUMN "caseId" INTEGER;

-- CreateTable
CREATE TABLE "AdminSession" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "token" TEXT NOT NULL,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "expiresAt" TIMESTAMP(3) NOT NULL,
    "isRevoked" BOOLEAN NOT NULL DEFAULT false,
    "lastActiveAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminSession_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AuditLog" (
    "id" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "action" TEXT NOT NULL,
    "targetType" TEXT NOT NULL,
    "targetId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "note" TEXT,
    "previousState" TEXT,
    "newState" TEXT,
    "ipAddress" TEXT,
    "userAgent" TEXT,
    "requestId" TEXT,
    "outcome" TEXT NOT NULL DEFAULT 'SUCCESS',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AuditLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "ModerationCase" (
    "id" SERIAL NOT NULL,
    "targetType" "ReportTargetType" NOT NULL,
    "targetId" TEXT NOT NULL,
    "status" "ModerationCaseStatus" NOT NULL DEFAULT 'NEW',
    "priorityScore" INTEGER NOT NULL DEFAULT 0,
    "assignedModeratorId" TEXT,
    "dueDate" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "ModerationCase_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "Appeal" (
    "id" SERIAL NOT NULL,
    "moderationActionId" INTEGER,
    "userId" TEXT NOT NULL,
    "userExplanation" TEXT NOT NULL,
    "status" "AppealStatus" NOT NULL DEFAULT 'SUBMITTED',
    "originalSnapshot" TEXT,
    "reviewerId" TEXT,
    "reviewReason" TEXT,
    "reviewNotes" TEXT,
    "reviewedAt" TIMESTAMP(3),
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "Appeal_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "PlatformSetting" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "value" TEXT NOT NULL,
    "category" TEXT NOT NULL DEFAULT 'GENERAL',
    "description" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "PlatformSetting_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "SettingChangeLog" (
    "id" SERIAL NOT NULL,
    "settingKey" TEXT NOT NULL,
    "previousValue" TEXT,
    "newValue" TEXT NOT NULL,
    "adminId" TEXT NOT NULL,
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "SettingChangeLog_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "FeatureFlag" (
    "id" TEXT NOT NULL,
    "key" TEXT NOT NULL,
    "isEnabled" BOOLEAN NOT NULL DEFAULT false,
    "description" TEXT,
    "rules" TEXT,
    "updatedBy" TEXT,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "FeatureFlag_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "UserDeletionJob" (
    "id" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "status" "DeletionJobStatus" NOT NULL DEFAULT 'PENDING',
    "legalHold" BOOLEAN NOT NULL DEFAULT false,
    "affectedCounts" TEXT,
    "requestedBy" TEXT NOT NULL,
    "confirmedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "completedAt" TIMESTAMP(3),

    CONSTRAINT "UserDeletionJob_pkey" PRIMARY KEY ("id")
);

-- CreateTable
CREATE TABLE "AdminNotificationLog" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "type" TEXT NOT NULL,
    "channel" TEXT NOT NULL DEFAULT 'IN_APP',
    "templateId" TEXT NOT NULL,
    "variables" TEXT,
    "status" "NotificationStatus" NOT NULL DEFAULT 'CREATED',
    "errorDetails" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdminNotificationLog_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE UNIQUE INDEX "AdminSession_token_key" ON "AdminSession"("token");

-- CreateIndex
CREATE INDEX "AdminSession_adminId_idx" ON "AdminSession"("adminId");

-- CreateIndex
CREATE INDEX "AdminSession_token_idx" ON "AdminSession"("token");

-- CreateIndex
CREATE INDEX "AuditLog_adminId_idx" ON "AuditLog"("adminId");

-- CreateIndex
CREATE INDEX "AuditLog_targetType_targetId_idx" ON "AuditLog"("targetType", "targetId");

-- CreateIndex
CREATE INDEX "AuditLog_createdAt_idx" ON "AuditLog"("createdAt");

-- CreateIndex
CREATE INDEX "ModerationCase_status_idx" ON "ModerationCase"("status");

-- CreateIndex
CREATE INDEX "ModerationCase_priorityScore_idx" ON "ModerationCase"("priorityScore");

-- CreateIndex
CREATE INDEX "ModerationCase_assignedModeratorId_idx" ON "ModerationCase"("assignedModeratorId");

-- CreateIndex
CREATE INDEX "Appeal_userId_idx" ON "Appeal"("userId");

-- CreateIndex
CREATE INDEX "Appeal_status_idx" ON "Appeal"("status");

-- CreateIndex
CREATE UNIQUE INDEX "PlatformSetting_key_key" ON "PlatformSetting"("key");

-- CreateIndex
CREATE INDEX "SettingChangeLog_settingKey_idx" ON "SettingChangeLog"("settingKey");

-- CreateIndex
CREATE UNIQUE INDEX "FeatureFlag_key_key" ON "FeatureFlag"("key");

-- CreateIndex
CREATE INDEX "UserDeletionJob_userId_idx" ON "UserDeletionJob"("userId");

-- CreateIndex
CREATE INDEX "UserDeletionJob_status_idx" ON "UserDeletionJob"("status");

-- CreateIndex
CREATE INDEX "AdminNotificationLog_userId_idx" ON "AdminNotificationLog"("userId");

-- CreateIndex
CREATE INDEX "AdminNotificationLog_status_idx" ON "AdminNotificationLog"("status");

-- CreateIndex
CREATE INDEX "Report_caseId_idx" ON "Report"("caseId");

-- AddForeignKey
ALTER TABLE "Report" ADD CONSTRAINT "Report_caseId_fkey" FOREIGN KEY ("caseId") REFERENCES "ModerationCase"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "AdminSession" ADD CONSTRAINT "AdminSession_adminId_fkey" FOREIGN KEY ("adminId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "ModerationCase" ADD CONSTRAINT "ModerationCase_assignedModeratorId_fkey" FOREIGN KEY ("assignedModeratorId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE RESTRICT ON UPDATE CASCADE;

-- AddForeignKey
ALTER TABLE "Appeal" ADD CONSTRAINT "Appeal_reviewerId_fkey" FOREIGN KEY ("reviewerId") REFERENCES "User"("id") ON DELETE SET NULL ON UPDATE CASCADE;

-- Temporary closed-beta admin access. Admin login uses User.adminRole (not AdminUser).
-- MFA is not wired to a real authenticator yet; 123456 is the shared test code
-- in src/app/api/admin/auth/mfa/route.ts. Remove this seed before a public launch.
INSERT INTO "User" (
  "id",
  "email",
  "name",
  "username",
  "role",
  "adminRole",
  "isMfaEnabled",
  "mfaSecret",
  "createdAt",
  "moderationStatus"
)
SELECT
  'cseedadmin000000000000001',
  'superadmin@platform.com',
  'Super Admin',
  'superadmin',
  'ADMIN',
  'SUPER_ADMIN',
  true,
  '123456',
  CURRENT_TIMESTAMP,
  'ACTIVE'
WHERE NOT EXISTS (
  SELECT 1 FROM "User" WHERE lower(email) = 'superadmin@platform.com'
);

UPDATE "User"
SET "adminRole" = 'SUPER_ADMIN',
    "disabledAt" = NULL,
    "isMfaEnabled" = true,
    "mfaSecret" = '123456'
WHERE lower(email) IN (
  'superadmin@platform.com',
  'testadmin2@amanah.local',
  'rashidminhas9112@gmail.com',
  'rashidamanah@gmail.com'
);
