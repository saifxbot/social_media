#!/bin/bash
set -e

echo "Creating Kafka topics..."

kafka-topics \
  --bootstrap-server kafka:9092 \
  --create --if-not-exists \
  --topic events \
  --partitions 3 \
  --replication-factor 1

echo "Kafka topics ready"
