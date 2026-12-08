-- Apply only after the new web code carrying exposure_id on QualifiedView is live.
-- Historical QualifiedView events cannot be attributed to feed impressions.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('feed_impression_to_qualified_view_rate', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
