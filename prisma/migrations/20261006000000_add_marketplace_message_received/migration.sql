-- Marketplace chat messages created no notification, so sellers (and buyers)
-- never learned that a new message had arrived.

-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'MARKETPLACE_MESSAGE_RECEIVED';
