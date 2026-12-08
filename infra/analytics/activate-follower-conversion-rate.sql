-- Apply only after the qualified-view verification endpoint and all web instances are live.
-- The first complete cohort becomes available seven days after activation.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('follower_conversion_rate', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
