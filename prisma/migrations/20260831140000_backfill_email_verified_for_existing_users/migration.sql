-- DataMigration: grandfather existing credential accounts as verified so the new
-- signup-OTP gate (which requires emailVerified before credentials login) does not
-- lock out users who signed up before email verification existed.
UPDATE "User"
SET "emailVerified" = "createdAt"
WHERE "emailVerified" IS NULL AND "password" IS NOT NULL;
