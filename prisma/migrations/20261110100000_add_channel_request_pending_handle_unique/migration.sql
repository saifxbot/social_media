-- Two simultaneous channel requests could both pass the app-level handle check and reserve the
-- same handle. Enforce it in the database: only one PENDING request per handle.
-- Partial index, so rejected/approved requests don't block a handle from being requested again.
-- Prisma's schema can't express a partial unique index, so it is intentionally not in schema.prisma.
-- Fails if duplicate PENDING handles already exist; resolve those by hand first.
CREATE UNIQUE INDEX "ChannelRequest_handle_pending_key" ON "ChannelRequest"("handle") WHERE "status" = 'PENDING';
