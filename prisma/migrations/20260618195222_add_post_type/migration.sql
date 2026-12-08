-- CreateEnum
CREATE TYPE "PostType" AS ENUM ('POST', 'VIDEO', 'SHORT', 'PODCAST', 'LIVE');

-- AlterTable
ALTER TABLE "Post" ADD COLUMN     "postType" "PostType" NOT NULL DEFAULT 'POST';
