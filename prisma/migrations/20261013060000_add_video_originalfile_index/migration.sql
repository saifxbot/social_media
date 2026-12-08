-- Post video lookup by file name on every feed/search/profile page and in the video sync.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Video_originalFile_idx" ON "Video"("originalFile");
