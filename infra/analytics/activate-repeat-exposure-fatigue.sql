-- Apply only after video watch-time exposure IDs and feed post action attribution are deployed.
-- Historical exposures and social actions are not backfilled.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('repeat_exposure_fatigue', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
