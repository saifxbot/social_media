-- Comment counts on every post.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Comment_postId_idx" ON "Comment"("postId");
