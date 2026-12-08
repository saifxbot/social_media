-- Link each Video to the Post that carries it. Until now the only link was
-- Video.originalFile = VisualMedia.fileName, which forced GET /api/videos to load
-- every matching file name into one `IN (...)` list to filter by post type; with
-- the imported YouTube library that list passes Postgres's bind-parameter limit.

-- AlterTable
ALTER TABLE "Video" ADD COLUMN "postId" INTEGER;

-- Backfill from the existing file-name link
UPDATE "Video" v
SET "postId" = vm."postId"
FROM "VisualMedia" vm
WHERE vm."type" = 'VIDEO'
  AND vm."fileName" = v."originalFile";

-- CreateIndex
CREATE INDEX "Video_postId_idx" ON "Video"("postId");

-- AddForeignKey
ALTER TABLE "Video" ADD CONSTRAINT "Video_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE SET NULL ON UPDATE CASCADE;
