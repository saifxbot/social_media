-- Run only after the web build with linked feed exposure/play events is live.
-- The metric intentionally has no historical backfill.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('play_rate', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
