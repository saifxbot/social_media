-- Repost counts on every post; the unique index leads with userId.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Post_repostOfId_idx" ON "Post"("repostOfId");
