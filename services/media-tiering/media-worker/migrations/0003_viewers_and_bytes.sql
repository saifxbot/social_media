-- Promotion counts distinct viewers (not playbacks) and estimated HostBrr bandwidth.

-- Estimated bytes streamed from HostBrr per video per day (watched seconds x
-- size / duration), for the "bandwidth" promotion rule.
ALTER TABLE view_counts ADD COLUMN hostbrr_bytes INTEGER NOT NULL DEFAULT 0;

-- One row per viewer that had a meaningful view of a video on a given day.
-- "viewer" is a keyed hash of the id the app passes, or the playback session
-- when it passes none. The promotion window counts DISTINCT viewers.
CREATE TABLE view_viewers (
  video_id TEXT NOT NULL,
  viewer   TEXT NOT NULL,
  day      INTEGER NOT NULL,
  PRIMARY KEY (video_id, viewer, day)
) WITHOUT ROWID;

CREATE INDEX view_viewers_day ON view_viewers (day);

-- Sessions now track progress, so repeated progress beacons add only the
-- seconds watched since the last one. Rows that existed before this
-- migration were only ever written for meaningful views.
ALTER TABLE view_sessions ADD COLUMN video_id TEXT;
ALTER TABLE view_sessions ADD COLUMN watched REAL NOT NULL DEFAULT 0;
ALTER TABLE view_sessions ADD COLUMN meaningful INTEGER NOT NULL DEFAULT 1;
