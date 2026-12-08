-- Interest onboarding is required for accounts created from now on. Accounts that already
-- exist are marked as done so they aren't pushed through it on their next visit.
UPDATE "User" SET "interestsOnboardedAt" = NOW() WHERE "interestsOnboardedAt" IS NULL;
