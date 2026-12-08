import { Kafka } from 'kafkajs';
import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';
import {
  detectClickHouseSchemaDrift,
  inspectRawKafkaPayload,
  SCHEMA_DRIFT_BASELINE,
  type ClickHouseColumn,
  type ClickHouseTable,
  type SchemaDriftFinding,
} from './schema-drift';

const COLUMN_QUERY = `
  SELECT table, name, type, default_kind, default_expression
  FROM system.columns
  WHERE database = 'analytics' AND table IN ('events', 'events_kafka')
`;
const TABLE_QUERY = `
  SELECT name, engine, create_table_query
  FROM system.tables
  WHERE database = 'analytics' AND name IN ('events', 'events_kafka', 'events_mv')
`;

async function checkClickHouse(): Promise<{ available: boolean; findings: SchemaDriftFinding[] }> {
  const client = getClickHouseClient();
  if (!client) return { available: false, findings: [] };
  try {
    const [columnsResult, tablesResult] = await Promise.all([
      client.query({ query: COLUMN_QUERY, format: 'JSONEachRow' }),
      client.query({ query: TABLE_QUERY, format: 'JSONEachRow' }),
    ]);
    const columns = (await columnsResult.json()) as ClickHouseColumn[];
    const tables = (await tablesResult.json()) as ClickHouseTable[];
    return { available: true, findings: detectClickHouseSchemaDrift(columns, tables) };
  } catch (error) {
    console.error('[schema-drift] ClickHouse inspection failed:', error);
    return { available: false, findings: [] };
  }
}

/** A separate group reads new topic messages without advancing analytics_group. */
async function sampleKafka(): Promise<{ available: boolean; messagesChecked: number; findings: SchemaDriftFinding[] }> {
  const brokers = process.env.KAFKA_BROKERS?.split(',')
    .map((broker) => broker.trim())
    .filter(Boolean);
  if (!brokers?.length) return { available: false, messagesChecked: 0, findings: [] };

  const topic = process.env.KAFKA_TOPIC || process.env.KAFKA_EVENTS_TOPIC || 'events';
  const consumer = new Kafka({ clientId: 'amanah-schema-drift', brokers }).consumer({
    groupId: 'analytics_schema_drift_v1',
  });
  let messagesChecked = 0;
  let crash: Error | null = null;
  const findings = new Map<string, SchemaDriftFinding>();
  consumer.on(consumer.events.CRASH, (event) => {
    crash = event.payload.error;
  });

  try {
    await consumer.connect();
    await consumer.subscribe({ topic, fromBeginning: false });
    await consumer.run({
      eachMessage: async ({ message }) => {
        messagesChecked++;
        for (const item of inspectRawKafkaPayload(message.value)) {
          findings.set(item.fingerprint, item);
        }
      },
    });
    // The scheduler runs every five minutes. Keep request time below common proxy limits.
    await new Promise((resolve) => setTimeout(resolve, 8_000));
    if (crash) throw crash;
    return { available: true, messagesChecked, findings: [...findings.values()] };
  } catch (error) {
    console.error('[schema-drift] Kafka sampling failed:', error);
    return { available: false, messagesChecked, findings: [] };
  } finally {
    await consumer.stop().catch(() => undefined);
    await consumer.disconnect().catch(() => undefined);
  }
}

/** Run from the authenticated scheduler route, then persist only safe finding keys. */
export async function runSchemaDriftCheck() {
  const [clickhouse, kafka] = await Promise.all([checkClickHouse(), sampleKafka()]);
  const findings = [...clickhouse.findings, ...kafka.findings];
  const check = await prisma.analyticsSchemaDriftCheck.create({
    data: {
      baselineVersion: SCHEMA_DRIFT_BASELINE,
      clickhouseAvailable: clickhouse.available,
      kafkaAvailable: kafka.available,
      kafkaMessagesChecked: kafka.messagesChecked,
      findings: {
        create: findings.map((item) => ({
          source: item.source,
          fingerprint: item.fingerprint,
          detail: item.detail,
        })),
      },
    },
  });

  return {
    checkedAt: check.checkedAt.toISOString(),
    baselineVersion: SCHEMA_DRIFT_BASELINE,
    clickhouseAvailable: clickhouse.available,
    kafkaAvailable: kafka.available,
    kafkaMessagesChecked: kafka.messagesChecked,
    findingCount: findings.length,
  };
}
