import { trackEvent } from '@/lib/event-tracker';
import {
  getPendingSearchResult,
  rememberSearchResultClick,
  reportSearchResultConsumed,
  SEARCH_CONSUMPTION_MS,
} from '../search-result-consumption';
import { getSearchSuccessRateMetric } from '../search-success-rate';

jest.mock('@/lib/event-tracker', () => ({ trackEvent: jest.fn() }));
jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: { $queryRaw: jest.fn() } }));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn(() => null) }));

const now = new Date('2026-10-29T12:00:00.000Z');
const startedAt = new Date('2026-10-20T12:00:00.000Z');

describe('search result consumption attribution', () => {
  const values = new Map<string, string>();
  beforeEach(() => {
    values.clear();
    jest.clearAllMocks();
    Object.defineProperty(globalThis, 'window', {
      configurable: true,
      value: {
        sessionStorage: {
          getItem: (key: string) => values.get(key) ?? null,
          setItem: (key: string, value: string) => values.set(key, value),
          removeItem: (key: string) => values.delete(key),
        },
      },
    });
  });
  afterEach(() => Reflect.deleteProperty(globalThis, 'window'));

  test('requires the same user and result, then emits once after 30 active seconds', () => {
    rememberSearchResultClick({
      searchId: 'search-1',
      resultType: 'video',
      resultContentId: '42',
      context: 'feed_channels_page',
      userId: 'user-1',
      clickedAtMs: 1000,
    });
    expect(getPendingSearchResult('user-2', 'video', 42, 2000)).toBeNull();
    expect(getPendingSearchResult('user-1', 'channel', 42, 2000)).toBeNull();
    expect(
      reportSearchResultConsumed({
        userId: 'user-1',
        resultType: 'video',
        resultContentId: 42,
        activeConsumptionMs: 29999,
        nowMs: 2000,
      }),
    ).toBe(false);
    expect(
      reportSearchResultConsumed({
        userId: 'user-1',
        resultType: 'video',
        resultContentId: 42,
        activeConsumptionMs: SEARCH_CONSUMPTION_MS,
        nowMs: 32000,
      }),
    ).toBe(true);
    expect(trackEvent).toHaveBeenCalledWith(
      expect.objectContaining({
        event_name: 'SearchResultConsumed',
        user_id: 'user-1',
        content_id: '42',
        properties: expect.objectContaining({ search_id: 'search-1', active_consumption_ms: 30000 }),
      }),
    );
    expect(
      reportSearchResultConsumed({
        userId: 'user-1',
        resultType: 'video',
        resultContentId: 42,
        activeConsumptionMs: 30000,
        nowMs: 33000,
      }),
    ).toBe(false);
    expect(trackEvent).toHaveBeenCalledTimes(1);
  });

  test('expires stale click attribution', () => {
    rememberSearchResultClick({
      searchId: 'search-2',
      resultType: 'channel',
      resultContentId: '9',
      context: 'channels_page',
      userId: 'user-1',
      clickedAtMs: 1000,
    });
    expect(getPendingSearchResult('user-1', 'channel', 9, 601001)).toBeNull();
    expect(trackEvent).not.toHaveBeenCalled();
  });
});

describe('Search Success Rate', () => {
  test('counts distinct searched sessions and matched 30-second outcomes', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ total_search_sessions: '10', successful_search_sessions: '4' }]);
    const result = await getSearchSuccessRateMetric(now, { readTrackingStart: async () => startedAt, runQuery });
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      totalSearchSessions: 10,
      successfulSearchSessions: 4,
      searchSuccessRate: 0.4,
    });
    const [query, params] = runQuery.mock.calls[0];
    expect(query).toContain("event_name = 'SearchPerformed'");
    expect(query).toContain("event_name = 'SearchResultClicked'");
    expect(query).toContain("event_name = 'SearchResultConsumed'");
    expect(query).toContain('c.result_content_id = o.result_content_id');
    expect(query).toContain('GROUP BY s.session_id');
    expect(params.window_end).toBe('2026-10-29 11:40:00.000');
  });

  test('separates unarmed, collecting, and valid empty cohorts', async () => {
    const runQuery = jest.fn().mockResolvedValue([{ total_search_sessions: 0, successful_search_sessions: 0 }]);
    expect(await getSearchSuccessRateMetric(now, { readTrackingStart: async () => null, runQuery })).toMatchObject({
      status: 'not_armed',
      available: false,
    });
    expect(
      await getSearchSuccessRateMetric(now, {
        readTrackingStart: async () => new Date('2026-10-29T11:55:00Z'),
        runQuery,
      }),
    ).toMatchObject({ status: 'collecting', available: false });
    expect(await getSearchSuccessRateMetric(now, { readTrackingStart: async () => startedAt, runQuery })).toMatchObject(
      { status: 'ready', available: true, searchSuccessRate: null },
    );
  });

  test('rejects impossible counts and query failures', async () => {
    const error = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    expect(
      await getSearchSuccessRateMetric(now, {
        readTrackingStart: async () => startedAt,
        runQuery: async () => [{ total_search_sessions: 1, successful_search_sessions: 2 }],
      }),
    ).toMatchObject({ status: 'unavailable', available: false });
    expect(
      await getSearchSuccessRateMetric(now, {
        readTrackingStart: async () => startedAt,
        runQuery: async () => {
          throw new Error('down');
        },
      }),
    ).toMatchObject({ status: 'unavailable', available: false });
    error.mockRestore();
  });
});
