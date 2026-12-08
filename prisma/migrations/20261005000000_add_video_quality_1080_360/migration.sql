-- The player only ever offered 720p and 480p. The transcode pipeline now also
-- produces 360p, and 1080p when the source is at least that tall.

-- AlterEnum
ALTER TYPE "VideoQuality" ADD VALUE 'P360';
ALTER TYPE "VideoQuality" ADD VALUE 'P1080';
