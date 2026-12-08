-- Run once only after the web code carrying signed-in meaningful-action IDs is live.
-- Earlier events are not backfilled. The dashboard waits for two complete UTC weeks.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('weekly_retained_engaged_users', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
