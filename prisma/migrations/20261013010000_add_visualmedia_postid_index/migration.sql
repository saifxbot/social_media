-- Loading each post's photos and videos.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "VisualMedia_postId_idx" ON "VisualMedia"("postId");
