-- Apply after NotificationOpened tracking is live on all web instances.
-- Old notifications are excluded from the created-notification cohort.
INSERT INTO "AnalyticsMetricTracking" ("metricKey", "startedAt")
VALUES ('notification_open_reengagement', CURRENT_TIMESTAMP)
ON CONFLICT ("metricKey") DO NOTHING;
