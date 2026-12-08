-- DROP TABLE IF EXISTS analytics.events_kafka;

CREATE MATERIALIZED VIEW analytics.events_mv
TO analytics.events
AS SELECT
    toUUIDOrDefault(event_id, generateUUIDv4())                    AS event_id,
    event_name,
    user_id,
    session_id,
    device_type,
    platform,
    content_id,
    creator_id,
    ad_id,
    experiment_id,
    variant_id,
    parseDateTime64BestEffort(timestamp, 3, 'UTC')                 AS timestamp,
    properties,
    _topic      AS kafka_topic,
    _partition  AS kafka_partition,
    _offset     AS kafka_offset
FROM analytics.events_kafka;