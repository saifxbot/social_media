-- Quote counts / lookups by quoted post.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Post_quoteOfId_idx" ON "Post"("quoteOfId");
