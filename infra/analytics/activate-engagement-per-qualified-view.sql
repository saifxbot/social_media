-- Apply only after the new web code is deployed on every instance.
-- Historic Watch Later insertions cannot be recovered once deleted, so no backfill.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('engagement_per_qualified_view', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
