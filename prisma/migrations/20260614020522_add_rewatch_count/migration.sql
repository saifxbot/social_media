-- CreateEnum
CREATE TYPE "ChannelRequestStatus" AS ENUM ('PENDING', 'APPROVED', 'REJECTED');

-- AlterTable
ALTER TABLE "VideoStats" ADD COLUMN     "rewatch_count" INTEGER NOT NULL DEFAULT 0;

-- CreateTable
CREATE TABLE "ChannelRequest" (
    "id" SERIAL NOT NULL,
    "userId" TEXT NOT NULL,
    "name" TEXT NOT NULL,
    "handle" TEXT NOT NULL,
    "about" TEXT,
    "category" "ChannelCategory" NOT NULL DEFAULT 'OTHER',
    "avatarUrl" TEXT,
    "bannerUrl" TEXT,
    "facebookUrl" TEXT,
    "youtubeUrl" TEXT,
    "instagramUrl" TEXT,
    "tiktokUrl" TEXT,
    "otherUrls" TEXT,
    "status" "ChannelRequestStatus" NOT NULL DEFAULT 'PENDING',
    "createdAt" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "reviewedAt" TIMESTAMP(3),
    "reviewedBy" TEXT,
    "rejectionReason" TEXT,

    CONSTRAINT "ChannelRequest_pkey" PRIMARY KEY ("id")
);

-- CreateIndex
CREATE INDEX "ChannelRequest_status_idx" ON "ChannelRequest"("status");

-- CreateIndex
CREATE INDEX "ChannelRequest_userId_idx" ON "ChannelRequest"("userId");

-- AddForeignKey
ALTER TABLE "ChannelRequest" ADD CONSTRAINT "ChannelRequest_userId_fkey" FOREIGN KEY ("userId") REFERENCES "User"("id") ON DELETE CASCADE ON UPDATE CASCADE;
