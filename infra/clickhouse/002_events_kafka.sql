
-- DROP VIEW IF EXISTS analytics.events_mv;
CREATE TABLE analytics.events_kafka
(
    event_id      Nullable(String),
    event_name    String,
    user_id       Nullable(String),
    session_id    String,
    device_type   String,
    platform      String,
    content_id    Nullable(String),
    creator_id    Nullable(String),
    ad_id         Nullable(String),
    experiment_id Nullable(String),
    variant_id    Nullable(String),
    timestamp     String,          -- receive as String, cast in MV
    properties    String
)
ENGINE = Kafka
SETTINGS
    kafka_broker_list   = 'kafka:9092',
    kafka_topic_list    = 'events',
    kafka_group_name    = 'analytics_group',
    kafka_format        = 'JSONEachRow',
    kafka_row_delimiter = '\n';