-- Proof of consent to the Terms of Service / Privacy Policy (Google Play UGC policy).
ALTER TABLE "User" ADD COLUMN "termsAcceptedAt" TIMESTAMP(3),
ADD COLUMN "termsVersion" TEXT;
