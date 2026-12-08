-- The app addresses videos by their path on the box (GET /media/<path> on the media
-- domain), so look them up by path.
CREATE INDEX videos_path ON videos (path);
