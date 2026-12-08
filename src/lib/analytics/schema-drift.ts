import { createHash } from 'node:crypto';
import { EVENTS, WireEventSchema } from '@/lib/analytics-events';

export const SCHEMA_DRIFT_BASELINE = '005_anonymous_identity';

export type SchemaDriftFinding = {
  source: 'clickhouse' | 'kafka_payload';
  fingerprint: string;
  detail: string;
};

export type ClickHouseColumn = {
  table: string;
  name: string;
  type: string;
  default_kind: string;
  default_expression: string;
};

export type ClickHouseTable = {
  name: string;
  engine: string;
  create_table_query: string;
};

type ColumnSpec = readonly [name: string, type: string, defaultKind?: string, defaultExpression?: string];

// This approved baseline matches infra/clickhouse/003_events_table.sql and
// infra/clickhouse/005_anonymous_identity.sql. Update it in the same PR as an
// approved ClickHouse migration, after the migration is ready to deploy.
const EVENT_COLUMNS: ColumnSpec[] = [
  ['event_id', 'UUID', 'DEFAULT', 'generateUUIDv4()'],
  ['event_name', 'LowCardinality(String)'],
  ['user_id', 'Nullable(String)'],
  ['anonymous_id', 'Nullable(String)'],
  ['session_id', 'String'],
  ['device_type', 'LowCardinality(String)'],
  ['platform', 'LowCardinality(String)'],
  ['content_id', 'Nullable(String)'],
  ['creator_id', 'Nullable(String)'],
  ['ad_id', 'Nullable(String)'],
  ['experiment_id', 'Nullable(String)'],
  ['variant_id', 'Nullable(String)'],
  ['timestamp', "DateTime64(3, 'UTC')"],
  ['event_date', 'Date', 'MATERIALIZED', 'toDate(timestamp)'],
  ['ingestion_time', 'DateTime', 'DEFAULT', 'now()'],
  ['kafka_topic', 'String'],
  ['kafka_partition', 'UInt64'],
  ['kafka_offset', 'UInt64'],
  ['properties', 'String'],
  ['ingestion_time_ms', "DateTime64(3, 'UTC')", 'DEFAULT', 'now64(3)'],
];

const KAFKA_COLUMNS: ColumnSpec[] = [
  ['event_id', 'Nullable(String)'],
  ['event_name', 'String'],
  ['user_id', 'Nullable(String)'],
  ['anonymous_id', 'Nullable(String)'],
  ['session_id', 'String'],
  ['device_type', 'String'],
  ['platform', 'String'],
  ['content_id', 'Nullable(String)'],
  ['creator_id', 'Nullable(String)'],
  ['ad_id', 'Nullable(String)'],
  ['experiment_id', 'Nullable(String)'],
  ['variant_id', 'Nullable(String)'],
  ['timestamp', 'String'],
  ['properties', 'String'],
];

function normalize(value: string): string {
  return value.replace(/[\s`"]+/g, '').toLowerCase();
}

function hash(value: string): string {
  return createHash('sha256').update(value).digest('hex').slice(0, 12);
}

function finding(source: SchemaDriftFinding['source'], fingerprint: string, detail: string): SchemaDriftFinding {
  return { source, fingerprint, detail };
}

export function detectClickHouseSchemaDrift(
  columns: ClickHouseColumn[],
  tables: ClickHouseTable[],
): SchemaDriftFinding[] {
  const findings: SchemaDriftFinding[] = [];
  const expectedTables = [
    ['events', 'MergeTree', EVENT_COLUMNS],
    ['events_kafka', 'Kafka', KAFKA_COLUMNS],
    ['events_mv', 'MaterializedView', null],
  ] as const;

  for (const [tableName, engine, expectedColumns] of expectedTables) {
    const table = tables.find((row) => row.name === tableName);
    if (!table) {
      findings.push(finding('clickhouse', `missing_table:${tableName}`, `Missing analytics.${tableName}`));
      continue;
    }
    if (table.engine !== engine) {
      findings.push(finding('clickhouse', `engine:${tableName}`, `Unexpected engine for analytics.${tableName}`));
    }
    if (!expectedColumns) continue;

    const actual = columns.filter((row) => row.table === tableName);
    const expectedNames = new Set(expectedColumns.map(([name]) => name));
    for (const [name, type, defaultKind = '', defaultExpression = ''] of expectedColumns) {
      const row = actual.find((candidate) => candidate.name === name);
      if (!row) {
        findings.push(finding('clickhouse', `missing_column:${tableName}.${name}`, `Missing ${tableName}.${name}`));
      } else if (
        normalize(row.type) !== normalize(type) ||
        normalize(row.default_kind || '') !== normalize(defaultKind) ||
        normalize(row.default_expression || '') !== normalize(defaultExpression)
      ) {
        findings.push(
          finding('clickhouse', `changed_column:${tableName}.${name}`, `Changed schema for ${tableName}.${name}`),
        );
      }
    }
    for (const row of actual) {
      if (!expectedNames.has(row.name)) {
        const digest = hash(row.name);
        findings.push(
          finding('clickhouse', `extra_column:${tableName}:${digest}`, `Unexpected ${tableName} column (${digest})`),
        );
      }
    }
  }

  const kafka = tables.find((row) => row.name === 'events_kafka');
  if (kafka) {
    const ddl = normalize(kafka.create_table_query);
    for (const [key, value] of [
      ['kafka_topic_list', 'events'],
      ['kafka_group_name', 'analytics_group'],
      ['kafka_format', 'JSONEachRow'],
    ]) {
      if (!ddl.includes(`${key}='${value.toLowerCase()}'`)) {
        findings.push(finding('clickhouse', `kafka_setting:${key}`, `Unexpected Kafka Engine ${key}`));
      }
    }
  }

  const view = tables.find((row) => row.name === 'events_mv');
  if (view) {
    const ddl = normalize(view.create_table_query);
    if (!ddl.includes('toanalytics.events') || !ddl.includes('fromanalytics.events_kafka')) {
      findings.push(finding('clickhouse', 'view_wiring:events_mv', 'Unexpected events materialized-view wiring'));
    }
    if (!ddl.includes('anonymous_id')) {
      findings.push(finding('clickhouse', 'view_identity:events_mv', 'Materialized view omits anonymous_id'));
    }
  }

  return findings;
}

const approvedEventNames = new Set<string>(Object.values(EVENTS));
const approvedWireFields = new Set(Object.keys(WireEventSchema.shape));

/** Validate the actual Kafka message bytes; do not persist payloads or field values. */
export function inspectRawKafkaPayload(value: Buffer | null): SchemaDriftFinding[] {
  if (value == null) return [finding('kafka_payload', 'null_message', 'Null message in analytics events topic')];
  if (value.length > 1_000_000) return [finding('kafka_payload', 'oversize_message', 'Analytics message exceeds 1 MB')];

  let payload: unknown;
  try {
    payload = JSON.parse(value.toString('utf8'));
  } catch {
    return [finding('kafka_payload', 'invalid_json', 'Analytics message is not valid JSON')];
  }
  if (payload == null || typeof payload !== 'object' || Array.isArray(payload)) {
    return [finding('kafka_payload', 'non_object', 'Analytics message is not a JSON object')];
  }

  const findings: SchemaDriftFinding[] = [];
  for (const key of Object.keys(payload)) {
    if (!approvedWireFields.has(key)) {
      const digest = hash(key);
      findings.push(finding('kafka_payload', `extra_field:${digest}`, `Unexpected wire field (${digest})`));
    }
  }
  const parsed = WireEventSchema.safeParse(payload);
  if (!parsed.success) {
    for (const issue of parsed.error.issues) {
      const path = issue.path.join('.') || 'message';
      findings.push(finding('kafka_payload', `invalid_field:${path}:${issue.code}`, `Invalid wire field ${path}`));
    }
  }
  const record = payload as Record<string, unknown>;
  if (typeof record.event_name === 'string' && !approvedEventNames.has(record.event_name)) {
    const digest = hash(record.event_name);
    findings.push(finding('kafka_payload', `unknown_event:${digest}`, `Unapproved event name (${digest})`));
  }
  if (typeof record.properties === 'string') {
    try {
      const properties = JSON.parse(record.properties);
      if (properties === null || typeof properties !== 'object' || Array.isArray(properties)) {
        findings.push(finding('kafka_payload', 'invalid_properties', 'Analytics properties are not a JSON object'));
      }
    } catch {
      findings.push(finding('kafka_payload', 'invalid_properties_json', 'Analytics properties are not valid JSON'));
    }
  }
  return [...new Map(findings.map((item) => [item.fingerprint, item])).values()];
}
