-- CreateEnum
DO $$ BEGIN
    CREATE TYPE "AdvertiserIdType" AS ENUM ('national_id', 'passport', 'drivers_license');
EXCEPTION
    WHEN duplicate_object THEN null;
END $$;

-- AlterTable: relax legacy required field, add structured KYC document columns
ALTER TABLE "AdvertiserVerification" ALTER COLUMN "documentType" DROP NOT NULL;
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "businessRegistrationDoc" TEXT;
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "idType" "AdvertiserIdType";
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "idDocumentFront" TEXT;
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "idDocumentBack" TEXT;
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "taxIdNumber" TEXT;
ALTER TABLE "AdvertiserVerification" ADD COLUMN IF NOT EXISTS "taxRegistrationDoc" TEXT;
