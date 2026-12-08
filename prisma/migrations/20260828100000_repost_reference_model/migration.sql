-- AlterEnum
ALTER TYPE "ActivityType" ADD VALUE 'POST_REPOST';

-- DropForeignKey
ALTER TABLE "PostRepost" DROP CONSTRAINT "PostRepost_postId_fkey";

-- DropForeignKey
ALTER TABLE "PostRepost" DROP CONSTRAINT "PostRepost_userId_fkey";

-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "repostOfId" INTEGER;

-- DataMigration: convert existing like-style PostRepost rows into real repost Post rows
INSERT INTO "Post" ("userId", "repostOfId", "visibility", "allowComment", "allowShare", "allowRepost", "createdAt")
SELECT "userId", "postId", 'PUBLIC', false, false, false, "createdAt" FROM "PostRepost";

-- DropTable
DROP TABLE "PostRepost";

-- CreateIndex
CREATE UNIQUE INDEX "Post_userId_repostOfId_key" ON "Post"("userId", "repostOfId");

-- AddForeignKey
ALTER TABLE "Post" ADD CONSTRAINT "Post_repostOfId_fkey" FOREIGN KEY ("repostOfId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
