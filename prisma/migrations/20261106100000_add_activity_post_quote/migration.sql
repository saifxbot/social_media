-- A new enum value cannot be used in the transaction that adds it, so it lives in its own migration.
ALTER TYPE "ActivityType" ADD VALUE IF NOT EXISTS 'POST_QUOTE';
