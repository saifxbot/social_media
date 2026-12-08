-- Which master file the R2 copy was made from: "<box>|<size_bytes>|<path>".
-- A copy is only served or revived while this still matches the registered
-- file, so re-registering a video with a new file can't bring back the old one.
ALTER TABLE videos ADD COLUMN r2_source TEXT;

UPDATE videos SET r2_source = box || '|' || size_bytes || '|' || path WHERE r2_key IS NOT NULL;
