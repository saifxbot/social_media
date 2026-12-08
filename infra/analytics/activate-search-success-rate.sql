-- Apply after SearchResultConsumed tracking is live on all web instances.
-- Historical searches and result clicks are not backfilled into this cohort.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('search_success_rate', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
