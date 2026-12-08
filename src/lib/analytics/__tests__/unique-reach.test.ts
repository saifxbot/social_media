jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));

import { buildContentExposureEvent, UniqueReachExposureGate } from '@/lib/analytics/unique-reach-exposure-gate';
import { CONTENT_SOURCE, CONTENT_TYPE, EVENTS } from '@/lib/analytics-events';
import { getUniqueReachMetric } from '@/lib/analytics/unique-reach';

const now = new Date('2026-11-25T12:00:00.000Z');
const armedAt = new Date('2026-11-01T00:00:00.000Z');

function queryRows() {
  return jest.fn<Promise<Record<string, unknown>[]>, [string, Record<string, unknown>?]>(async (query: string) => {
    if (query.includes('unattributed_creator_events')) {
      return [
        {
          unique_accounts: '3',
          reached_contents: '2',
          reached_creators: '1',
          exposure_events: '7',
          unattributed_creator_events: '1',
        },
      ];
    }
    if (query.includes('GROUP BY content_type')) {
      return [
        { content_type: 'post', content_id: '10', unique_accounts: '3' },
        { content_type: 'video', content_id: '20', unique_accounts: '2' },
      ];
    }
    return [{ creator_id: 'creator-1', unique_accounts: '3' }];
  });
}

describe('Unique Reach exposure gate', () => {
  it('requires one continuous visible second and emits once', () => {
    const gate = new UniqueReachExposureGate();
    expect(gate.update(true, 0)).toBe(false);
    expect(gate.remainingMs(250)).toBe(750);
    expect(gate.update(false, 500)).toBe(false);
    expect(gate.update(true, 1000)).toBe(false);
    expect(gate.update(true, 1999)).toBe(false);
    expect(gate.update(true, 2000)).toBe(true);
    expect(gate.update(true, 3000)).toBe(false);
    expect(gate.remainingMs(3000)).toBeNull();
  });

  it('emits an identifiable, versioned exposure without inventing a creator', () => {
    expect(
      buildContentExposureEvent({
        viewerId: 'viewer-1',
        contentId: 42,
        contentType: CONTENT_TYPE.POST,
        contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
      }),
    ).toMatchObject({
      event_name: EVENTS.CONTENT_EXPOSED,
      user_id: 'viewer-1',
      content_id: '42',
      properties: { object_type: 'post', visible_ms: 1000, min_viewport_ratio: 0.5, metric_version: 1 },
    });
    expect(
      buildContentExposureEvent({
        viewerId: '',
        contentId: 42,
        contentType: CONTENT_TYPE.POST,
        contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
      }),
    ).toBeNull();
  });
});

describe('Unique Reach metric', () => {
  it('uses one post-deploy window for distinct account, content, and creator reach', async () => {
    const runQuery = queryRows();
    const result = await getUniqueReachMetric(now, { readTrackingStart: async () => armedAt, runQuery });
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      uniqueAccounts: 3,
      reachedContents: 2,
      reachedCreators: 1,
      exposureEvents: 7,
      unattributedCreatorEvents: 1,
      topContent: [
        { contentType: 'post', contentId: '10', uniqueAccounts: 3 },
        { contentType: 'video', contentId: '20', uniqueAccounts: 2 },
      ],
      topCreators: [{ creatorId: 'creator-1', uniqueAccounts: 3 }],
      window: { start: armedAt.toISOString(), end: now.toISOString() },
    });
    expect(runQuery).toHaveBeenCalledTimes(3);
    for (const [query, params] of runQuery.mock.calls) {
      expect(query).toContain("event_name = 'ContentExposed'");
      expect(query).toContain("platform = 'web'");
      expect(query).toContain("JSONExtractUInt(properties, 'visible_ms') >= 1000");
      expect(query).toContain("JSONExtractString(properties, 'object_type') IN ('post', 'video')");
      expect(params?.window_start).toBe('2026-11-01 00:00:00.000');
    }
  });

  it('distinguishes an empty valid cohort from unarmed and unavailable data', async () => {
    const runQuery = jest.fn(async (query: string) =>
      query.includes('unattributed_creator_events')
        ? [
            {
              unique_accounts: 0,
              reached_contents: 0,
              reached_creators: 0,
              exposure_events: 0,
              unattributed_creator_events: 0,
            },
          ]
        : [],
    );
    expect(await getUniqueReachMetric(now, { readTrackingStart: async () => armedAt, runQuery })).toMatchObject({
      available: true,
      uniqueAccounts: 0,
      topContent: [],
    });
    expect(await getUniqueReachMetric(now, { readTrackingStart: async () => null })).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(await getUniqueReachMetric(now, { readTrackingStart: async () => armedAt })).toMatchObject({
      available: false,
      status: 'unavailable',
    });
  });

  it('uses a rolling 30-day start once exposure tracking is older than 30 days', async () => {
    const runQuery = queryRows();
    const result = await getUniqueReachMetric(now, {
      readTrackingStart: async () => new Date('2026-09-01T00:00:00.000Z'),
      runQuery,
    });
    expect(result).toMatchObject({
      available: true,
      partialCoverage: false,
      window: { start: '2026-10-26T12:00:00.000Z', end: now.toISOString() },
    });
  });

  it('rejects inconsistent account totals and ambiguous rankings', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => {});
    try {
      const invalidTotal = queryRows();
      invalidTotal.mockImplementation(async (query: string) =>
        query.includes('unattributed_creator_events')
          ? [
              {
                unique_accounts: 8,
                reached_contents: 2,
                reached_creators: 1,
                exposure_events: 7,
                unattributed_creator_events: 1,
              },
            ]
          : [],
      );
      expect(
        await getUniqueReachMetric(now, { readTrackingStart: async () => armedAt, runQuery: invalidTotal }),
      ).toMatchObject({
        available: false,
        status: 'unavailable',
      });

      const repeated = queryRows();
      repeated.mockImplementation(async (query: string) => {
        if (query.includes('unattributed_creator_events')) {
          return [
            {
              unique_accounts: 3,
              reached_contents: 2,
              reached_creators: 1,
              exposure_events: 7,
              unattributed_creator_events: 0,
            },
          ];
        }
        if (query.includes('GROUP BY content_type')) {
          return [
            { content_type: 'post', content_id: '10', unique_accounts: 3 },
            { content_type: 'post', content_id: '10', unique_accounts: 2 },
          ];
        }
        return [{ creator_id: 'creator-1', unique_accounts: 3 }];
      });
      expect(
        await getUniqueReachMetric(now, { readTrackingStart: async () => armedAt, runQuery: repeated }),
      ).toMatchObject({
        available: false,
        status: 'unavailable',
      });
    } finally {
      log.mockRestore();
    }
  });
});
