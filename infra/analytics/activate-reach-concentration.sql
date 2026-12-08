-- Apply only after creator_id is live for QualifiedView events on every video surface.
-- This starts a post-deployment cohort; historical unattributed views are not backfilled.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('reach_concentration', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
