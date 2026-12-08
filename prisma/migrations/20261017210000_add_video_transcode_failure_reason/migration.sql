-- Persist last transcode failure message for admin Media Operations.
ALTER TABLE "VideoTranscode" ADD COLUMN "failureReason" TEXT;
