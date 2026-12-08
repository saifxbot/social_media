-- Apply only after every web instance serves QualifiedWatchTime progress events.
-- No historical watch-time backfill is attempted.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('qualified_watch_time_per_active_user', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
