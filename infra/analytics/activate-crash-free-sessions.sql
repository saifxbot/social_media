-- Apply only after the client error tracking code is live on every web instance.
-- Historical sessions are excluded so they are not treated as crash-free by default.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('crash_free_sessions', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
