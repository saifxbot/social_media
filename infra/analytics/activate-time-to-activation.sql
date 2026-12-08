-- Apply only after the new web and worker code is live on every instance.
-- This arms the post-deploy signup cohort; before this row exists, the
-- dashboard intentionally reports the metric as unavailable.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('time_to_activation', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
