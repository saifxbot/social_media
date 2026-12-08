import { getEventPipelineHealth } from '@/lib/analytics/event-pipeline-health';

jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-10-20T12:00:00.000Z');

describe('event pipeline health', () => {
  it('calculates unknown identity and browser-event ingestion latency', async () => {
    const run = jest.fn().mockResolvedValue([
      {
        total_events: '100',
        unknown_identity_events: '25',
        missing_session_events: '0',
        client_events: '60',
        latency_samples: '58',
        clock_skew_events: '2',
        latency_p50_ms: 320,
        latency_p95_ms: 2450,
      },
    ]);
    const result = await getEventPipelineHealth(now, run);
    expect(result).toMatchObject({
      available: true,
      periodDays: 7,
      totalEvents: 100,
      unknownIdentityEvents: 25,
      unknownIdentityRate: 0.25,
      clientEvents: 60,
      latencySamples: 58,
      clockSkewEvents: 2,
      latencyP50Ms: 320,
      latencyP95Ms: 2450,
    });
    expect(run.mock.calls[0][0]).toContain("ifNull(anonymous_id, '')");
    expect(run.mock.calls[0][0]).toContain('toUnixTimestamp64Milli(ingestion_time_ms)');
    expect(run.mock.calls[0][1]).toEqual({
      window_start: '2026-10-13 12:00:00',
      window_end: '2026-10-20 12:00:00',
    });
  });

  it('keeps latency unavailable before client-tagged events arrive', async () => {
    const run = jest.fn().mockResolvedValue([
      {
        total_events: 20,
        unknown_identity_events: 20,
        missing_session_events: 0,
        client_events: 0,
        latency_samples: 0,
        clock_skew_events: 0,
        latency_p50_ms: 0,
        latency_p95_ms: 0,
      },
    ]);
    const result = await getEventPipelineHealth(now, run);
    expect(result.available).toBe(true);
    expect(result.unknownIdentityRate).toBe(1);
    expect(result.latencyP50Ms).toBeNull();
    expect(result.latencyP95Ms).toBeNull();
  });

  it('distinguishes unavailable ClickHouse from a valid empty window', async () => {
    const unavailable = await getEventPipelineHealth(now);
    expect(unavailable.available).toBe(false);
    expect(unavailable.unknownIdentityRate).toBeNull();

    const run = jest.fn().mockResolvedValue([
      {
        total_events: 0,
        unknown_identity_events: 0,
        missing_session_events: 0,
        client_events: 0,
        latency_samples: 0,
        clock_skew_events: 0,
        latency_p50_ms: null,
        latency_p95_ms: null,
      },
    ]);
    const empty = await getEventPipelineHealth(now, run);
    expect(empty.available).toBe(true);
    expect(empty.unknownIdentityRate).toBeNull();
  });

  it('rejects contradictory counts instead of displaying healthy zeros', async () => {
    const run = jest.fn().mockResolvedValue([
      {
        total_events: 2,
        unknown_identity_events: 3,
        missing_session_events: 0,
        client_events: 0,
        latency_samples: 0,
        clock_skew_events: 0,
        latency_p50_ms: null,
        latency_p95_ms: null,
      },
    ]);
    const result = await getEventPipelineHealth(now, run);
    expect(result.available).toBe(false);
  });
});
