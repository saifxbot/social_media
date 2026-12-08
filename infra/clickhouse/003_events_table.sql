-- DROP TABLE IF EXISTS analytics.events;

CREATE TABLE analytics.events
(
    event_id        UUID DEFAULT generateUUIDv4(),
    event_name      LowCardinality(String),
    user_id         Nullable(String),
    session_id      String,
    device_type     LowCardinality(String),
    platform        LowCardinality(String),
    content_id      Nullable(String),
    creator_id      Nullable(String),
    ad_id           Nullable(String),
    experiment_id   Nullable(String),
    variant_id      Nullable(String),
    timestamp       DateTime64(3, 'UTC'),
    event_date      Date MATERIALIZED toDate(timestamp),
    ingestion_time  DateTime DEFAULT now(),
    kafka_topic     String,        -- plain String, matches virtual col type
    kafka_partition UInt64,
    kafka_offset    UInt64,
    properties      String
)
ENGINE = MergeTree
PARTITION BY toYYYYMM(event_date)
ORDER BY (
    event_date,
    event_name,
    platform,
    coalesce(user_id, ''),
    coalesce(content_id, ''),
    timestamp
)
TTL event_date + INTERVAL 18 MONTH;