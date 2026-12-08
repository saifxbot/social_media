-- Apply only after all web instances with ContentExposed tracking are deployed.
-- This starts the accurate post-deployment cohort; no historical exposure backfill.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('unique_reach', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
