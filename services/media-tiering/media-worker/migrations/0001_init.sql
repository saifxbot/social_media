-- One row per video. HostBrr always holds the master file; R2 holds a copy
-- only while the video is hot.
CREATE TABLE videos (
  id               TEXT PRIMARY KEY,
  box              TEXT NOT NULL,              -- key into HOSTBRR_BOXES
  path             TEXT NOT NULL,              -- file path on the box, relative to its media root
  size_bytes       INTEGER NOT NULL,
  duration_sec     REAL,                       -- optional; enables the "% watched" rule
  content_type     TEXT NOT NULL,
  published_at     INTEGER NOT NULL,           -- unix ms; drives the "recent" rule
  -- cold:      HostBrr only
  -- promoting: copy to R2 in progress (still served from HostBrr)
  -- hot:       served from R2
  -- demoting:  served from HostBrr again; R2 copy deleted after demote_after
  tier             TEXT NOT NULL DEFAULT 'cold'
                   CHECK (tier IN ('cold', 'promoting', 'hot', 'demoting')),
  -- Bumped on every promotion and part of the R2 key, so a late delete of an
  -- old copy can never remove a newer one.
  generation       INTEGER NOT NULL DEFAULT 0,
  r2_key           TEXT,
  tier_changed_at  INTEGER NOT NULL,
  demote_after     INTEGER,
  last_view_at     INTEGER,                    -- last meaningful view, unix ms
  promote_failures INTEGER NOT NULL DEFAULT 0,
  last_error       TEXT,
  created_at       INTEGER NOT NULL,
  updated_at       INTEGER NOT NULL
);

CREATE INDEX videos_tier_changed ON videos (tier, tier_changed_at);
CREATE INDEX videos_tier_last_view ON videos (tier, last_view_at);

-- Meaningful views per video per UTC day; a rolling window is a SUM over days.
CREATE TABLE view_counts (
  video_id TEXT NOT NULL,
  day      INTEGER NOT NULL,                   -- days since unix epoch (UTC)
  views    INTEGER NOT NULL,
  PRIMARY KEY (video_id, day)
) WITHOUT ROWID;

CREATE INDEX view_counts_day ON view_counts (day);

-- One row per playback session that already produced a meaningful view, so a
-- replayed beacon is counted once.
CREATE TABLE view_sessions (
  session_id TEXT PRIMARY KEY,
  created_at INTEGER NOT NULL
) WITHOUT ROWID;

CREATE INDEX view_sessions_created ON view_sessions (created_at);

-- Small key/value table for runtime switches and health-check state.
CREATE TABLE settings (
  key        TEXT PRIMARY KEY,
  value      TEXT NOT NULL,
  updated_at INTEGER NOT NULL
);
