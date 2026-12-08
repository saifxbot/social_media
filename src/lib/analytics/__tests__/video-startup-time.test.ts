jest.mock('@/lib/clickhouse', () => ({ queryClickHouse: jest.fn() }));

import { queryClickHouse } from '@/lib/clickhouse';
import { VideoStartupAttempt } from '@/lib/analytics/video-startup-attempt';
import { getVideoStartupTimeMetric } from '@/lib/analytics/video-startup-time';

const queryMock = queryClickHouse as jest.MockedFunction<typeof queryClickHouse>;

describe('VideoStartupAttempt', () => {
  it('measures the first successful frame exactly once', () => {
    const attempt = new VideoStartupAttempt();
    expect(attempt.start(100)).toBe(true);
    expect(attempt.start(110)).toBe(false);
    expect(attempt.complete(123.6)).toBe(24);
    expect(attempt.start(200)).toBe(false);
    expect(attempt.complete(220)).toBeNull();
  });

  it('cancels interrupted playback and permits a new first-frame attempt', () => {
    const attempt = new VideoStartupAttempt();
    expect(attempt.start(100)).toBe(true);
    attempt.cancel();
    expect(attempt.complete(150)).toBeNull();
    expect(attempt.start(200)).toBe(true);
    expect(attempt.complete(230)).toBe(30);
  });

  it('rejects invalid or reversed monotonic times', () => {
    const attempt = new VideoStartupAttempt();
    expect(attempt.start(Number.NaN)).toBe(false);
    expect(attempt.start(-1)).toBe(false);
    expect(attempt.start(100)).toBe(true);
    expect(attempt.complete(99)).toBeNull();
    expect(attempt.complete(Number.POSITIVE_INFINITY)).toBeNull();
    expect(attempt.complete(100)).toBe(0);
  });
});

describe('getVideoStartupTimeMetric', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports p50/p95 of distinct successful playback IDs over 30 days', async () => {
    queryMock.mockResolvedValue([{ sample_count: '12', p50_ms: '180', p95_ms: '870' }]);
    await expect(getVideoStartupTimeMetric()).resolves.toEqual({
      available: true,
      periodDays: 30,
      sampleCount: 12,
      p50Ms: 180,
      p95Ms: 870,
    });
    const sql = queryMock.mock.calls[0][0];
    expect(sql).toContain("event_name = 'VideoFirstFrameRendered'");
    expect(sql).toContain('INTERVAL 30 DAY');
    expect(sql).toContain('GROUP BY playback_id');
    expect(sql).toContain('quantileExact(0.95)(startup_ms)');
  });

  it('distinguishes a valid empty cohort from unavailable data', async () => {
    queryMock.mockResolvedValueOnce([{ sample_count: '0', p50_ms: null, p95_ms: null }]).mockResolvedValueOnce([]);
    await expect(getVideoStartupTimeMetric()).resolves.toEqual({
      available: true,
      periodDays: 30,
      sampleCount: 0,
      p50Ms: null,
      p95Ms: null,
    });
    await expect(getVideoStartupTimeMetric()).resolves.toMatchObject({ available: false, p50Ms: null });
  });

  it('rejects inconsistent percentiles rather than displaying false data', async () => {
    queryMock
      .mockResolvedValueOnce([{ sample_count: 2, p50_ms: 900, p95_ms: 100 }])
      .mockResolvedValueOnce([{ sample_count: 2, p50_ms: null, p95_ms: null }]);
    await expect(getVideoStartupTimeMetric()).resolves.toMatchObject({ available: false, p50Ms: null });
    await expect(getVideoStartupTimeMetric()).resolves.toMatchObject({ available: false, p50Ms: null });
  });
});
