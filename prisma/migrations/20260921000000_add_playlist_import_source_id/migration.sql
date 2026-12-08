-- AlterTable
ALTER TABLE "Playlist" ADD COLUMN "importSourceId" TEXT;

-- CreateIndex
CREATE UNIQUE INDEX "Playlist_importSourceId_key" ON "Playlist"("importSourceId");
