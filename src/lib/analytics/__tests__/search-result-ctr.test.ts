jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

const { getSearchResultCtrMetric } =
  require('@/lib/analytics/search-result-ctr') as typeof import('@/lib/analytics/search-result-ctr');
const now = new Date('2026-10-25T12:00:00.000Z');

describe('Search Result Click-Through Rate', () => {
  it('counts distinct clicked results over distinct rendered results', async () => {
    const runQuery = jest.fn().mockResolvedValueOnce([{ result_impressions: '8', clicked_results: '2' }]);
    await expect(getSearchResultCtrMetric(now, runQuery)).resolves.toEqual({
      available: true,
      periodDays: 30,
      resultImpressions: 8,
      clickedResults: 2,
      clickThroughRate: 0.25,
      window: { start: '2026-09-25T12:00:00.000Z', end: now.toISOString() },
    });
    const sql = runQuery.mock.calls[0][0];
    expect(sql).toContain('GROUP BY search_id, result_type, result_content_id');
    expect(sql).toContain('countIf(impressions > 0 AND clicks > 0 AND first_click_at >= first_impression_at)');
    expect(sql).toContain("JSONExtractUInt(properties, 'metric_version') = 1");
  });

  it('distinguishes no rendered results from unavailable ClickHouse', async () => {
    await expect(
      getSearchResultCtrMetric(now, async () => [{ result_impressions: 0, clicked_results: 0 }]),
    ).resolves.toMatchObject({ available: true, resultImpressions: 0, clickThroughRate: null });
    await expect(getSearchResultCtrMetric(now, async () => [])).resolves.toMatchObject({ available: false });
  });

  it('rejects impossible counts and query failures', async () => {
    const log = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    await expect(
      getSearchResultCtrMetric(now, async () => [{ result_impressions: 1, clicked_results: 2 }]),
    ).resolves.toMatchObject({ available: false });
    await expect(
      getSearchResultCtrMetric(now, async () => {
        throw new Error('down');
      }),
    ).resolves.toMatchObject({ available: false });
    log.mockRestore();
  });
});
