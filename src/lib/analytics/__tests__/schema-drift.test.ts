import { detectClickHouseSchemaDrift, inspectRawKafkaPayload } from '../schema-drift';
import { summarizeSchemaDrift } from '../schema-drift-metric';

const event = {
  event_name: 'SessionStarted',
  session_id: 'session-1',
  device_type: 'desktop',
  platform: 'web',
  timestamp: '2026-10-29T12:00:00.000Z',
};

describe('Schema Drift Incidents', () => {
  test('checks actual Kafka bytes against the approved wire envelope without storing values', () => {
    expect(inspectRawKafkaPayload(Buffer.from(JSON.stringify(event)))).toEqual([]);
    const bad = inspectRawKafkaPayload(
      Buffer.from(JSON.stringify({ ...event, session_id: 42, secret_email: 'x@y.com' })),
    );
    expect(bad.map((item) => item.fingerprint)).toEqual(
      expect.arrayContaining([expect.stringMatching(/^extra_field:/), 'invalid_field:session_id:invalid_type']),
    );
    expect(JSON.stringify(bad)).not.toContain('x@y.com');
    expect(inspectRawKafkaPayload(Buffer.from('{')).map((item) => item.fingerprint)).toEqual(['invalid_json']);
    expect(
      inspectRawKafkaPayload(Buffer.from(JSON.stringify({ ...event, properties: '{' }))).map(
        (item) => item.fingerprint,
      ),
    ).toEqual(['invalid_properties_json']);
    expect(
      inspectRawKafkaPayload(Buffer.from(JSON.stringify({ ...event, event_name: 'UnapprovedEvent' }))).map(
        (item) => item.fingerprint,
      ),
    ).toEqual([expect.stringMatching(/^unknown_event:/)]);
  });

  test('reports missing ClickHouse tables and changed Kafka Engine settings as separate findings', () => {
    expect(detectClickHouseSchemaDrift([], []).map((item) => item.fingerprint)).toEqual([
      'missing_table:events',
      'missing_table:events_kafka',
      'missing_table:events_mv',
    ]);
    const findings = detectClickHouseSchemaDrift(
      [],
      [
        {
          name: 'events_kafka',
          engine: 'Kafka',
          create_table_query:
            "CREATE TABLE analytics.events_kafka ENGINE = Kafka SETTINGS kafka_topic_list = 'wrong', kafka_group_name = 'analytics_group', kafka_format = 'JSONEachRow'",
        },
      ],
    );
    expect(findings.map((item) => item.fingerprint)).toContain('kafka_setting:kafka_topic_list');
  });

  test('counts distinct seven-day findings only after fresh checks and raw Kafka samples', () => {
    const now = new Date('2026-10-29T12:00:00.000Z');
    const finding = { source: 'kafka_payload', fingerprint: 'invalid_json', detail: 'Invalid JSON' };
    const check = (checkedAt: string, kafkaMessagesChecked: number, findings = [finding]) => ({
      checkedAt: new Date(checkedAt),
      clickhouseAvailable: true,
      kafkaAvailable: true,
      kafkaMessagesChecked,
      findings,
    });
    expect(summarizeSchemaDrift([check('2026-10-29T11:59:00.000Z', 0, [])], now)).toMatchObject({
      status: 'collecting',
      incidentCount: null,
    });
    expect(
      summarizeSchemaDrift([check('2026-10-29T11:59:00.000Z', 1), check('2026-10-28T12:00:00.000Z', 2)], now),
    ).toMatchObject({ status: 'ready', incidentCount: 1, kafkaMessagesChecked: 3 });
    expect(summarizeSchemaDrift([check('2026-10-29T11:40:00.000Z', 1)], now)).toMatchObject({
      status: 'stale',
      incidentCount: null,
    });
    expect(
      summarizeSchemaDrift([check('2026-10-29T11:59:00.000Z', 1), check('2026-10-20T12:00:00.000Z', 1)], now),
    ).toMatchObject({ status: 'ready', incidentCount: 1, kafkaMessagesChecked: 1 });
  });
});
