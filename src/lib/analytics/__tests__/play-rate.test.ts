jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { FeedPlayImpressionGate } from '@/lib/analytics/feed-play-impression-gate';
import { buildContentExposureEvent } from '@/lib/analytics/unique-reach-exposure-gate';
import { getPlayRateMetric } from '@/lib/analytics/play-rate';
import { CONTENT_SOURCE, CONTENT_TYPE } from '@/lib/analytics-events';

const now = new Date('2026-11-25T12:00:00.000Z');
const armedAt = new Date('2026-11-01T00:00:00.000Z');

describe('feed impression and play attribution', () => {
  it('links a play after exposure exactly once', () => {
    const gate = new FeedPlayImpressionGate();
    expect(gate.recordExposure('exposure-1')).toBeNull();
    expect(gate.recordPlay()).toBe('exposure-1');
    expect(gate.recordPlay()).toBeNull();
    expect(gate.recordExposure('exposure-2')).toBeNull();
  });

  it('links a quick play when the exposure becomes eligible, and resets for another video', () => {
    const gate = new FeedPlayImpressionGate();
    expect(gate.recordPlay()).toBeNull();
    expect(gate.recordExposure('exposure-1')).toBe('exposure-1');
    gate.reset();
    expect(gate.recordExposure('exposure-2')).toBeNull();
    expect(gate.recordPlay()).toBe('exposure-2');
  });

  it('attaches the shared ID to the versioned video exposure', () => {
    expect(
      buildContentExposureEvent({
        contentId: 'video-5',
        contentType: CONTENT_TYPE.VIDEO,
        viewerId: 'viewer-1',
        contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
        exposureId: 'exposure-1',
      })?.properties,
    ).toMatchObject({ exposure_id: 'exposure-1', object_type: 'video', content_source: 'homepage_feed' });
  });
});

describe('Play Rate', () => {
  it('matches first starts to eligible feed-video impressions in the post-deploy window', async () => {
    const runQuery = jest.fn<
      Promise<Array<{ eligible_impressions: string; play_starts: string }>>,
      [string, Record<string, unknown>]
    >(async () => [{ eligible_impressions: '10', play_starts: '4' }]);
    const result = await getPlayRateMetric(now, { readTrackingStart: async () => armedAt, runQuery });
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      eligibleImpressions: 10,
      playStarts: 4,
      playRate: 0.4,
      window: { start: armedAt.toISOString(), end: now.toISOString() },
    });
    expect(runQuery).toHaveBeenCalledTimes(1);
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("event_name = 'ContentExposed'");
    expect(query).toContain("event_name = 'VideoPlayStarted'");
    expect(query).toContain("JSONExtractString(properties, 'object_type') = 'video'");
    expect(query).toContain("JSONExtractString(properties, 'content_source') = 'homepage_feed'");
    expect(query).toContain('eligible.exposure_id = played.exposure_id');
    expect(query).toContain('eligible.session_id = played.session_id');
    expect(params.window_start).toBe('2026-11-01 00:00:00.000');
  });

  it('distinguishes an empty measured cohort from an unarmed metric', async () => {
    const empty = await getPlayRateMetric(now, {
      readTrackingStart: async () => armedAt,
      runQuery: async () => [{ eligible_impressions: 0, play_starts: 0 }],
    });
    expect(empty).toMatchObject({ available: true, status: 'ready', playRate: null });
    const unarmed = await getPlayRateMetric(now, { readTrackingStart: async () => null });
    expect(unarmed).toMatchObject({ available: false, status: 'not_armed', playRate: null });
  });

  it('uses a rolling 30-day window after the first 30 days', async () => {
    const result = await getPlayRateMetric(now, {
      readTrackingStart: async () => new Date('2026-09-01T00:00:00.000Z'),
      runQuery: async () => [{ eligible_impressions: 2, play_starts: 1 }],
    });
    expect(result.partialCoverage).toBe(false);
    expect(result.window.start).toBe('2026-10-26T12:00:00.000Z');
  });

  it('marks malformed, impossible, or failed queries unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    for (const rows of [
      [{ eligible_impressions: 1, play_starts: 2 }],
      [{ eligible_impressions: 'bad', play_starts: 0 }],
      [],
    ]) {
      const result = await getPlayRateMetric(now, {
        readTrackingStart: async () => armedAt,
        runQuery: async () => rows,
      });
      expect(result).toMatchObject({ available: false, status: 'unavailable', playRate: null });
    }
    const failed = await getPlayRateMetric(now, {
      readTrackingStart: async () => armedAt,
      runQuery: async () => {
        throw new Error('down');
      },
    });
    expect(failed.status).toBe('unavailable');
    log.mockRestore();
  });
});
