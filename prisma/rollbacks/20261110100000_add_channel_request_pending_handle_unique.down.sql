-- MANUAL ROLLBACK for 20261110100000_add_channel_request_pending_handle_unique.
-- NOT a Prisma migration: run by hand with psql.
DROP INDEX IF EXISTS "ChannelRequest_handle_pending_key";
