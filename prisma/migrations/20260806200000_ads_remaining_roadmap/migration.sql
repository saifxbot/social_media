-- Ads remaining roadmap: advertiser KYC/account, billing wallet, spend ledger, changes-requested reviews

CREATE TYPE "AdvertiserAccountStatus" AS ENUM ('DRAFT', 'PENDING_REVIEW', 'APPROVED', 'REJECTED', 'SUSPENDED');
CREATE TYPE "AdvertiserMemberRole" AS ENUM ('OWNER', 'EDITOR', 'VIEWER');
CREATE TYPE "AdvertiserVerificationStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');
CREATE TYPE "AdPaymentTxnType" AS ENUM ('TOP_UP', 'SPEND', 'REFUND', 'ADJUSTMENT');
CREATE TYPE "AdPaymentTxnStatus" AS ENUM ('PENDING', 'COMPLETED', 'FAILED', 'CANCELLED');
CREATE TYPE "AdInvoiceStatus" AS ENUM ('DRAFT', 'ISSUED', 'PAID', 'VOID');

ALTER TYPE "AdReviewStatus" ADD VALUE IF NOT EXISTS 'CHANGES_REQUESTED';

CREATE TABLE "AdvertiserAccount" (
    "id" TEXT NOT NULL,
    "ownerUserId" TEXT NOT NULL,
    "businessName" TEXT NOT NULL,
    "website" TEXT,
    "country" TEXT,
    "category" TEXT,
    "contactEmail" TEXT,
    "contactPhone" TEXT,
    "status" "AdvertiserAccountStatus" NOT NULL DEFAULT 'DRAFT',
    "rejectionReason" TEXT,
    "balance" DOUBLE PRECISION NOT NULL DEFAULT 0,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "approvedAt" TIMESTAMP(3),
    "approvedBy" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "updatedAt" TIMESTAMP(3) NOT NULL,

    CONSTRAINT "AdvertiserAccount_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdvertiserAccountUser" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "userId" TEXT NOT NULL,
    "role" "AdvertiserMemberRole" NOT NULL DEFAULT 'VIEWER',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdvertiserAccountUser_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdvertiserVerification" (
    "id" TEXT NOT NULL,
    "accountId" TEXT NOT NULL,
    "documentType" TEXT NOT NULL,
    "documentUrl" TEXT,
    "notes" TEXT,
    "status" "AdvertiserVerificationStatus" NOT NULL DEFAULT 'PENDING',
    "submittedAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,

    CONSTRAINT "AdvertiserVerification_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdInvoice" (
    "id" TEXT NOT NULL,
    "advertiserAccountId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "status" "AdInvoiceStatus" NOT NULL DEFAULT 'DRAFT',
    "periodStart" TIMESTAMP(3),
    "periodEnd" TIMESTAMP(3),
    "lineItems" JSONB,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "paidAt" TIMESTAMP(3),

    CONSTRAINT "AdInvoice_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdPaymentTransaction" (
    "id" TEXT NOT NULL,
    "advertiserAccountId" TEXT NOT NULL,
    "invoiceId" TEXT,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "type" "AdPaymentTxnType" NOT NULL,
    "status" "AdPaymentTxnStatus" NOT NULL DEFAULT 'PENDING',
    "provider" TEXT NOT NULL DEFAULT 'MANUAL',
    "providerRef" TEXT,
    "note" TEXT,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdPaymentTransaction_pkey" PRIMARY KEY ("id")
);

CREATE TABLE "AdSpendLedger" (
    "id" TEXT NOT NULL,
    "campaignId" INTEGER NOT NULL,
    "adSetId" TEXT,
    "creativeId" INTEGER,
    "impressionId" INTEGER,
    "advertiserId" TEXT NOT NULL,
    "amount" DOUBLE PRECISION NOT NULL,
    "currency" TEXT NOT NULL DEFAULT 'USD',
    "reason" TEXT NOT NULL,
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,

    CONSTRAINT "AdSpendLedger_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "AdvertiserAccount_ownerUserId_idx" ON "AdvertiserAccount"("ownerUserId");
CREATE INDEX "AdvertiserAccount_status_idx" ON "AdvertiserAccount"("status");
CREATE UNIQUE INDEX "AdvertiserAccountUser_accountId_userId_key" ON "AdvertiserAccountUser"("accountId", "userId");
CREATE INDEX "AdvertiserAccountUser_userId_idx" ON "AdvertiserAccountUser"("userId");
CREATE INDEX "AdvertiserVerification_accountId_status_idx" ON "AdvertiserVerification"("accountId", "status");
CREATE INDEX "AdInvoice_advertiserAccountId_createdAt_idx" ON "AdInvoice"("advertiserAccountId", "createdAt");
CREATE INDEX "AdInvoice_status_idx" ON "AdInvoice"("status");
CREATE INDEX "AdPaymentTransaction_advertiserAccountId_createdAt_idx" ON "AdPaymentTransaction"("advertiserAccountId", "createdAt");
CREATE INDEX "AdPaymentTransaction_type_status_idx" ON "AdPaymentTransaction"("type", "status");
CREATE INDEX "AdSpendLedger_campaignId_createdAt_idx" ON "AdSpendLedger"("campaignId", "createdAt");
CREATE INDEX "AdSpendLedger_adSetId_createdAt_idx" ON "AdSpendLedger"("adSetId", "createdAt");
CREATE INDEX "AdSpendLedger_advertiserId_createdAt_idx" ON "AdSpendLedger"("advertiserId", "createdAt");

ALTER TABLE "AdvertiserAccount" ADD CONSTRAINT "AdvertiserAccount_ownerUserId_fkey" FOREIGN KEY ("ownerUserId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdvertiserAccountUser" ADD CONSTRAINT "AdvertiserAccountUser_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "AdvertiserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdvertiserAccountUser" ADD CONSTRAINT "AdvertiserAccountUser_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdvertiserVerification" ADD CONSTRAINT "AdvertiserVerification_accountId_fkey" FOREIGN KEY ("accountId") REFERENCES "AdvertiserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdInvoice" ADD CONSTRAINT "AdInvoice_advertiserAccountId_fkey" FOREIGN KEY ("advertiserAccountId") REFERENCES "AdvertiserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdPaymentTransaction" ADD CONSTRAINT "AdPaymentTransaction_advertiserAccountId_fkey" FOREIGN KEY ("advertiserAccountId") REFERENCES "AdvertiserAccount"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "AdPaymentTransaction" ADD CONSTRAINT "AdPaymentTransaction_invoiceId_fkey" FOREIGN KEY ("invoiceId") REFERENCES "AdInvoice"("id") ON DELETE SET NULL ON UPDATE CASCADE;
