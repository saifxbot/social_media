-- AlterTable
ALTER TABLE "Message" ADD COLUMN     "imageFileName" TEXT,
ALTER COLUMN "content" DROP NOT NULL;
