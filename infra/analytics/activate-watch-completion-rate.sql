-- Run after the web deployment emits paired playback events on all video surfaces.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('watch_completion_rate_v2', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
