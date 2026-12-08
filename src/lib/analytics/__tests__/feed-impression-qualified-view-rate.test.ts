jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { getFeedImpressionQualifiedViewRate } from '@/lib/analytics/feed-impression-qualified-view-rate';

const now = new Date('2026-11-25T12:00:00.000Z');
const armedAt = new Date('2026-11-01T00:00:00.000Z');

describe('Feed Impression to Qualified View Rate', () => {
  it('matches qualified views to eligible feed-video impressions with the exact exposure and identity', async () => {
    const runQuery = jest.fn<
      Promise<Array<{ eligible_impressions: string; qualified_impressions: string }>>,
      [string, Record<string, unknown>]
    >(async () => [{ eligible_impressions: '10', qualified_impressions: '3' }]);
    const result = await getFeedImpressionQualifiedViewRate(now, {
      readTrackingStart: async () => armedAt,
      runQuery,
    });
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      eligibleImpressions: 10,
      qualifiedImpressions: 3,
      rate: 0.3,
      window: { start: armedAt.toISOString(), end: now.toISOString() },
    });
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("event_name = 'ContentExposed'");
    expect(query).toContain("event_name = 'QualifiedView'");
    expect(query).toContain("JSONExtractString(properties, 'object_type') = 'video'");
    expect(query).toContain("JSONExtractString(properties, 'content_source') = 'homepage_feed'");
    expect(query).toContain("JSONExtractUInt(properties, 'active_watch_ms') >= 3000");
    expect(query).toContain('eligible.exposure_id = qualified.exposure_id');
    expect(query).toContain('eligible.user_id = qualified.user_id');
    expect(query).toContain('eligible.session_id = qualified.session_id');
    expect(query).toContain('eligible.content_id = qualified.content_id');
    expect(params.window_start).toBe('2026-11-01 00:00:00.000');
  });

  it('keeps an empty measured cohort distinct from an unarmed metric', async () => {
    const empty = await getFeedImpressionQualifiedViewRate(now, {
      readTrackingStart: async () => armedAt,
      runQuery: async () => [{ eligible_impressions: 0, qualified_impressions: 0 }],
    });
    expect(empty).toMatchObject({ available: true, status: 'ready', rate: null });
    const unarmed = await getFeedImpressionQualifiedViewRate(now, { readTrackingStart: async () => null });
    expect(unarmed).toMatchObject({ available: false, status: 'not_armed', rate: null });
  });

  it('uses a rolling 30-day window after the first 30 days', async () => {
    const result = await getFeedImpressionQualifiedViewRate(now, {
      readTrackingStart: async () => new Date('2026-09-01T00:00:00.000Z'),
      runQuery: async () => [{ eligible_impressions: 2, qualified_impressions: 1 }],
    });
    expect(result.partialCoverage).toBe(false);
    expect(result.window.start).toBe('2026-10-26T12:00:00.000Z');
    expect(result.rate).toBe(0.5);
  });

  it('marks malformed, impossible, or failed query results unavailable', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    for (const rows of [
      [{ eligible_impressions: 1, qualified_impressions: 2 }],
      [{ eligible_impressions: 'bad', qualified_impressions: 0 }],
      [],
    ]) {
      const result = await getFeedImpressionQualifiedViewRate(now, {
        readTrackingStart: async () => armedAt,
        runQuery: async () => rows,
      });
      expect(result).toMatchObject({ available: false, status: 'unavailable', rate: null });
    }
    const failed = await getFeedImpressionQualifiedViewRate(now, {
      readTrackingStart: async () => armedAt,
      runQuery: async () => {
        throw new Error('down');
      },
    });
    expect(failed.status).toBe('unavailable');
    log.mockRestore();
  });
});
