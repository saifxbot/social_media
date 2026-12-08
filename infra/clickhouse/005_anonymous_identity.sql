-- Apply manually to an existing dev volume before deploying producers that send anonymous_id.
-- Confirm Kafka analytics_group lag is zero and retain SHOW CREATE output before this change.
-- Existing events retain NULL anonymous_id; never backfill or invent identities.
ALTER TABLE analytics.events
    ADD COLUMN IF NOT EXISTS anonymous_id Nullable(String) AFTER user_id;

-- Keep the existing second-precision ingestion_time for historical filters.
-- Millisecond precision is required for sub-second client-to-ClickHouse latency.
ALTER TABLE analytics.events
    ADD COLUMN IF NOT EXISTS ingestion_time_ms DateTime64(3, 'UTC') DEFAULT now64(3);

DROP TABLE IF EXISTS analytics.events_mv;
DROP TABLE IF EXISTS analytics.events_kafka;

CREATE TABLE analytics.events_kafka
(
    event_id      Nullable(String),
    event_name    String,
    user_id       Nullable(String),
    anonymous_id  Nullable(String),
    session_id    String,
    device_type   String,
    platform      String,
    content_id    Nullable(String),
    creator_id    Nullable(String),
    ad_id         Nullable(String),
    experiment_id Nullable(String),
    variant_id    Nullable(String),
    timestamp     String,
    properties    String
)
ENGINE = Kafka
SETTINGS
    kafka_broker_list   = 'kafka:9092',
    kafka_topic_list    = 'events',
    kafka_group_name    = 'analytics_group',
    kafka_format        = 'JSONEachRow',
    kafka_row_delimiter = '\n';

CREATE MATERIALIZED VIEW analytics.events_mv
TO analytics.events
AS SELECT
    toUUIDOrDefault(event_id, generateUUIDv4()) AS event_id,
    event_name,
    user_id,
    anonymous_id,
    session_id,
    device_type,
    platform,
    content_id,
    creator_id,
    ad_id,
    experiment_id,
    variant_id,
    parseDateTime64BestEffort(timestamp, 3, 'UTC') AS timestamp,
    properties,
    _topic AS kafka_topic,
    _partition AS kafka_partition,
    _offset AS kafka_offset
FROM analytics.events_kafka;
