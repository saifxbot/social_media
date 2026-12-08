-- Apply after all web instances emit post-success channel subscription events.
-- No historical channel events are backfilled; the dashboard flags a partial 30-day window.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('follow_unfollow_rates', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
