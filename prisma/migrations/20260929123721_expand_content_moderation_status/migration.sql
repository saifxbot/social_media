-- Extends the item-3 video-only fix to the rest of the admin content status
-- endpoint (src/app/api/admin/content/[type]/[id]/status/route.ts): its
-- RESTRICT action writes ModerationStatus 'RESTRICTED', which didn't exist
-- for any content type, so it was rejected with a clean 400 rather than
-- crashing. Adding it (+ DELETED, which the same endpoint's state machine
-- already assumes) and removalType/moderationSnapshot on Post, Comment,
-- VideoComment and Channel - Video already got these in
-- 20260929121925_add_video_policy_fields - makes HIDE/RESTRICT/REMOVE/RESTORE
-- work for every content type that endpoint handles, not just video.
-- AlterEnum
ALTER TYPE "ModerationStatus" ADD VALUE 'RESTRICTED';
ALTER TYPE "ModerationStatus" ADD VALUE 'DELETED';

-- AlterTable
ALTER TABLE "Post" ADD COLUMN "removalType" TEXT;
ALTER TABLE "Post" ADD COLUMN "moderationSnapshot" TEXT;

-- AlterTable
ALTER TABLE "Comment" ADD COLUMN "removalType" TEXT;
ALTER TABLE "Comment" ADD COLUMN "moderationSnapshot" TEXT;

-- AlterTable
ALTER TABLE "VideoComment" ADD COLUMN "removalType" TEXT;
ALTER TABLE "VideoComment" ADD COLUMN "moderationSnapshot" TEXT;

-- AlterTable
ALTER TABLE "Channel" ADD COLUMN "removalType" TEXT;
ALTER TABLE "Channel" ADD COLUMN "moderationSnapshot" TEXT;
