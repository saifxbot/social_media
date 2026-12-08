-- Abuse limits. Views and watch progress come from players, so a client could claim watching
-- it never did to push videos into R2 (R2 storage is the cost being protected).

-- Watching credited to each viewer per UTC day, across all videos. A viewer can't be
-- credited more than about twice the time since their first report that day (two videos at
-- once), more than POLICY.viewerDailyWatchSeconds, or more than POLICY.viewerDailyViews
-- meaningful views.
CREATE TABLE viewer_days (
  viewer     TEXT NOT NULL,              -- keyed hash, as in view_viewers
  day        INTEGER NOT NULL,           -- days since unix epoch (UTC)
  first_at   INTEGER NOT NULL,           -- unix ms of the viewer's first report that day
  credited   REAL NOT NULL DEFAULT 0,    -- seconds of watching credited that day
  views      INTEGER NOT NULL DEFAULT 0, -- meaningful views counted that day
  last_grant REAL NOT NULL DEFAULT 0,    -- seconds the latest report was granted (see db.ts)
  PRIMARY KEY (viewer, day)
) WITHOUT ROWID;

-- Bytes the automatic rules copied to R2 per UTC day, capped by POLICY.dailyPromotionGB so
-- that no amount of fake viewers can copy more than that in a day.
CREATE TABLE promotion_days (
  day   INTEGER PRIMARY KEY,
  bytes INTEGER NOT NULL
);
