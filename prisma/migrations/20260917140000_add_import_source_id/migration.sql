-- AlterTable
ALTER TABLE "User" ADD COLUMN "importSourceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "User_importSourceId_key" ON "User"("importSourceId");

-- AlterTable
ALTER TABLE "Channel" ADD COLUMN "importSourceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Channel_importSourceId_key" ON "Channel"("importSourceId");
