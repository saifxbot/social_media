-- Apply only after the new web code is live on every instance.
-- Start a clean post-deployment first-touch cohort; historical sources are not backfilled.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('acquisition_source_quality', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
