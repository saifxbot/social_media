UPDATE "UserPrivacySetting"
SET "privateSubscriptions" = true;

ALTER TABLE "UserPrivacySetting"
ALTER COLUMN "privateSubscriptions" SET DEFAULT true;
