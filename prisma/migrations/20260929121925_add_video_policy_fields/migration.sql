-- Video policy enforcement (item 3): the admin content status endpoint
-- (src/app/api/admin/content/[type]/[id]/status/route.ts) and its UI
-- (ContentDetail.tsx) already read/write isAgeRestricted, isCommentsDisabled,
-- isSensitive, removalType and moderationSnapshot on Video, but none of these
-- columns existed, so every video moderation action through that endpoint
-- threw a Prisma validation error. Scoped to Video only; Post/Comment/
-- VideoComment/Channel go through the same endpoint but are a separate,
-- wider fix (RESTRICTED/DELETED aren't valid ModerationStatus values either).
-- AlterTable
ALTER TABLE "Video" ADD COLUMN "removalType" TEXT;
ALTER TABLE "Video" ADD COLUMN "moderationSnapshot" TEXT;
ALTER TABLE "Video" ADD COLUMN "isAgeRestricted" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Video" ADD COLUMN "isSensitive" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "Video" ADD COLUMN "isCommentsDisabled" BOOLEAN NOT NULL DEFAULT false;
