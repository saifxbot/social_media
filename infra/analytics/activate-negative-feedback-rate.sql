-- Apply after the feed post exposure-ID and negative-feedback code is live on every web instance.
-- Historical exposures lack this ID and are intentionally excluded.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('negative_feedback_rate', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
