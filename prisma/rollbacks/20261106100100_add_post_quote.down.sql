-- MANUAL ROLLBACK for 20261106100100_add_post_quote (and the index in ...100200).
-- NOT a Prisma migration: Prisma never runs this folder. Run it by hand with psql, inside a
-- transaction, on a database snapshot first. Roll back the application code to the commit before
-- "feat: add quote post schema and read model" BEFORE or together with this script, otherwise the
-- old code and the dropped columns disagree.
--
-- Set the cutoff to the moment migration ...100100 was applied (see "finished_at" in
-- "_prisma_migrations"). Only quotes created BEFORE the cutoff were backfilled from reposts; quotes
-- created after it are real quotes and have no repost form to go back to.
--
--   psql "$DATABASE_URL" -v cutoff="'2026-11-07 00:00:00+00'" -f 20261106100100_add_post_quote.down.sql

BEGIN;

-- 1. Restore backfilled quotes to reposts. Skip any that would collide with the unique
--    ("userId", "repostOfId") constraint, i.e. the user has since also plain-reposted that post.
--    Those few stay as quotes and are listed by step 2.
WITH restorable AS (
  SELECT q."id"
  FROM "Post" q
  WHERE q."isQuote" = true
    AND q."quoteOfId" IS NOT NULL
    AND q."createdAt" < :cutoff::timestamptz
    AND NOT EXISTS (
      SELECT 1 FROM "Post" r
      WHERE r."userId" = q."userId" AND r."repostOfId" = q."quoteOfId"
    )
),
-- Notifications first: they are matched through the quote's id, which does not change.
notif AS (
  UPDATE "Activity" a SET "type" = 'POST_REPOST'
  WHERE a."type" = 'POST_QUOTE' AND a."sourceId" IN (SELECT "id" FROM restorable)
  RETURNING 1
)
UPDATE "Post" p SET "repostOfId" = p."quoteOfId", "isQuote" = false, "quoteOfId" = NULL
WHERE p."id" IN (SELECT "id" FROM restorable);

-- 2. Anything still marked as a quote is either newer than the cutoff, collided in step 1, or lost
--    its quoted post (quoteOfId NULL). Review these rows before continuing; they are lost as
--    quotes once the columns are dropped (they remain as ordinary text posts).
SELECT "id", "userId", "quoteOfId", "createdAt" FROM "Post" WHERE "isQuote" = true ORDER BY "id";

-- 3. Remaining POST_QUOTE notifications have no meaning without quotes.
DELETE FROM "Activity" WHERE "type" = 'POST_QUOTE';

-- 4. Drop the structures added by the migration. (The 'POST_QUOTE' enum value cannot be removed
--    from a Postgres enum without recreating the type; leaving it is harmless.)
DROP INDEX IF EXISTS "Post_quoteOfId_idx";
ALTER TABLE "Post" DROP CONSTRAINT IF EXISTS "Post_quoteOfId_fkey";
ALTER TABLE "Post" DROP COLUMN "quoteOfId", DROP COLUMN "isQuote";

-- 5. Make Prisma forget the forward migrations, otherwise `migrate deploy` thinks they ran.
DELETE FROM "_prisma_migrations"
WHERE "migration_name" IN (
  '20261106100200_add_post_quoteofid_index',
  '20261106100100_add_post_quote',
  '20261106100000_add_activity_post_quote'
);

-- Inspect the output of step 2, then COMMIT; or ROLLBACK; to abort.
-- COMMIT;
ROLLBACK;
