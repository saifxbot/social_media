-- Apply only after the feed tracking and admin dashboard code is deployed.
-- Historical home-feed batches cannot be reconstructed from this event.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('recommendation_novelty_diversity', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
