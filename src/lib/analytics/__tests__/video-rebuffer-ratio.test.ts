jest.mock('@/lib/clickhouse', () => ({ queryClickHouse: jest.fn() }));

import { queryClickHouse } from '@/lib/clickhouse';
import { VideoRebufferAccumulator } from '@/lib/analytics/video-rebuffer-accumulator';
import { getVideoRebufferRatioMetric } from '@/lib/analytics/video-rebuffer-ratio';

const queryMock = queryClickHouse as jest.MockedFunction<typeof queryClickHouse>;

describe('VideoRebufferAccumulator', () => {
  it('excludes startup and counts post-first-frame playback and buffering', () => {
    const sample = new VideoRebufferAccumulator();
    sample.transition('rebuffering', 100);
    expect(sample.snapshot(200)).toBeNull();
    expect(sample.observeFirstFrame(1000)).toBe(true);
    sample.transition('playing', 1000);
    sample.transition('rebuffering', 3000);
    sample.transition('playing', 3500);
    expect(sample.snapshot(4500)).toEqual({ playbackMs: 3000, rebufferMs: 500 });
  });

  it('excludes paused, seeking, hidden, and off-screen intervals represented as idle', () => {
    const sample = new VideoRebufferAccumulator();
    sample.observeFirstFrame(100);
    sample.transition('playing', 100);
    sample.transition('idle', 1100);
    sample.transition('rebuffering', 4100);
    sample.transition('idle', 4600);
    expect(sample.snapshot(8000)).toEqual({ playbackMs: 1000, rebufferMs: 500 });
  });

  it('rejects invalid clock values and cannot count a second first frame', () => {
    const sample = new VideoRebufferAccumulator();
    expect(sample.observeFirstFrame(Number.NaN)).toBe(false);
    expect(sample.observeFirstFrame(100)).toBe(true);
    expect(sample.observeFirstFrame(200)).toBe(false);
    sample.transition('playing', 100);
    sample.transition('rebuffering', 90);
    sample.transition('rebuffering', Number.POSITIVE_INFINITY);
    expect(sample.snapshot(200)).toEqual({ playbackMs: 100, rebufferMs: 0 });
  });
});

describe('getVideoRebufferRatioMetric', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports a weighted 30-day ratio from the latest snapshot per playback', async () => {
    queryMock.mockResolvedValue([{ sample_count: '3', playback_ms: '9000', rebuffer_ms: '1000' }]);
    await expect(getVideoRebufferRatioMetric()).resolves.toEqual({
      available: true,
      periodDays: 30,
      sampleCount: 3,
      playbackMs: 9000,
      rebufferMs: 1000,
      rebufferRatio: 0.1,
    });
    const sql = queryMock.mock.calls[0][0];
    expect(sql).toContain("event_name = 'VideoPlaybackQualitySample'");
    expect(sql).toContain('INTERVAL 30 DAY');
    expect(sql).toContain('argMax(tuple(playback_ms, rebuffer_ms), snapshot_seq)');
  });

  it('distinguishes empty, smooth, and unavailable cohorts', async () => {
    queryMock
      .mockResolvedValueOnce([{ sample_count: '0', playback_ms: '0', rebuffer_ms: '0' }])
      .mockResolvedValueOnce([{ sample_count: '2', playback_ms: '5000', rebuffer_ms: '0' }])
      .mockResolvedValueOnce([]);
    await expect(getVideoRebufferRatioMetric()).resolves.toMatchObject({ available: true, rebufferRatio: null });
    await expect(getVideoRebufferRatioMetric()).resolves.toMatchObject({ available: true, rebufferRatio: 0 });
    await expect(getVideoRebufferRatioMetric()).resolves.toMatchObject({ available: false, rebufferRatio: null });
  });

  it('rejects invalid counts and query failures', async () => {
    queryMock
      .mockResolvedValueOnce([{ sample_count: 1, playback_ms: -1, rebuffer_ms: 10 }])
      .mockResolvedValueOnce([{ sample_count: 1, playback_ms: 0, rebuffer_ms: 0 }])
      .mockRejectedValueOnce(new Error('down'));
    for (let i = 0; i < 3; i += 1) {
      await expect(getVideoRebufferRatioMetric()).resolves.toMatchObject({ available: false });
    }
  });
});
