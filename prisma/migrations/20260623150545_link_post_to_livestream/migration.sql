-- AlterTable
ALTER TABLE "LiveStream" ADD COLUMN     "postId" INTEGER;

-- CreateIndex
CREATE UNIQUE INDEX "LiveStream_postId_key" ON "LiveStream"("postId");

-- AddForeignKey
ALTER TABLE "LiveStream" ADD CONSTRAINT "LiveStream_postId_fkey" FOREIGN KEY ("postId") REFERENCES "Post"("id") ON DELETE CASCADE ON UPDATE CASCADE;
