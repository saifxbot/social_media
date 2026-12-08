-- Apply only after the new web code is live on every instance.
-- This starts a clean post-deployment visitor cohort; historical events are not backfilled.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('visitor_to_signup', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
