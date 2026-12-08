-- Follower lookup on every feed request; the unique index leads with followerId.
-- CONCURRENTLY builds the index without locking writes. It cannot run inside a transaction,
-- so this migration holds exactly one statement.
CREATE INDEX CONCURRENTLY IF NOT EXISTS "Follow_followingId_idx" ON "Follow"("followingId");
