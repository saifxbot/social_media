-- Run after the dashboard code is deployed. Only videos created after this timestamp
-- can enter a full 30-day qualified-view observation window.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('content_half_life', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
