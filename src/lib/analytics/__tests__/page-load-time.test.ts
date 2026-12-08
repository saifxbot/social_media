jest.mock('@/lib/clickhouse', () => ({ queryClickHouse: jest.fn() }));

import { queryClickHouse } from '@/lib/clickhouse';
import { resolvePageLoadSurface, toPageLoadLCPProps } from '@/lib/analytics/page-load-lcp-event';
import { getPageLoadTimeMetric } from '@/lib/analytics/page-load-time';

const queryMock = queryClickHouse as jest.MockedFunction<typeof queryClickHouse>;

describe('Page Load Time LCP event contract', () => {
  it('classifies both admin host formats and admin routes correctly', () => {
    expect(resolvePageLoadSurface('admin-amanahdev.islamicapps.ai', '/admin/login')).toBe('admin');
    expect(resolvePageLoadSurface('admin.example.com', '/')).toBe('admin');
    expect(resolvePageLoadSurface('amanah-dev.islamicapps.ai', '/admin/analytics')).toBe('admin');
    expect(resolvePageLoadSurface('amanah-dev.islamicapps.ai', '/feed')).toBe('social');
  });

  it('records valid LCP with a stable metric ID and surface, without a raw URL', () => {
    expect(
      toPageLoadLCPProps({ name: 'LCP', id: 'v4-123', value: 1234.6, navigationType: 'navigate' }, 'social'),
    ).toEqual({
      metric_id: 'v4-123',
      lcp_ms: 1235,
      surface: 'social',
      navigation_type: 'navigate',
      metric_version: 1,
    });
  });

  it('rejects other vitals, missing identity, and invalid durations', () => {
    expect(toPageLoadLCPProps({ name: 'INP', id: 'one', value: 200 }, 'admin')).toBeNull();
    expect(toPageLoadLCPProps({ name: 'LCP', id: ' ', value: 200 }, 'admin')).toBeNull();
    expect(toPageLoadLCPProps({ name: 'LCP', id: 'one', value: 0 }, 'admin')).toBeNull();
    expect(toPageLoadLCPProps({ name: 'LCP', id: 'one', value: 0.1 }, 'admin')).toBeNull();
    expect(toPageLoadLCPProps({ name: 'LCP', id: 'one', value: Number.NaN }, 'admin')).toBeNull();
    expect(toPageLoadLCPProps({ name: 'LCP', id: 'one', value: 300001 }, 'admin')).toBeNull();
  });
});

describe('getPageLoadTimeMetric', () => {
  beforeEach(() => jest.clearAllMocks());

  it('reports separate p75/p95 values for social and admin loads over 30 days', async () => {
    queryMock.mockResolvedValue([
      {
        social_samples: '20',
        social_p75_ms: '1500',
        social_p95_ms: '3000',
        admin_samples: '5',
        admin_p75_ms: '900',
        admin_p95_ms: '1600',
      },
    ]);
    await expect(getPageLoadTimeMetric()).resolves.toEqual({
      available: true,
      periodDays: 30,
      measure: 'LCP',
      social: { sampleCount: 20, p75Ms: 1500, p95Ms: 3000 },
      admin: { sampleCount: 5, p75Ms: 900, p95Ms: 1600 },
    });
    const sql = queryMock.mock.calls[0][0];
    expect(sql).toContain("event_name = 'PageLoadLCP'");
    expect(sql).toContain('INTERVAL 30 DAY');
    expect(sql).toContain('GROUP BY surface, metric_id');
    expect(sql).toContain('max(lcp_ms)');
    expect(sql).toContain('quantileExactIf(0.95)');
  });

  it('distinguishes an empty measured surface from an unavailable query', async () => {
    queryMock
      .mockResolvedValueOnce([
        {
          social_samples: 1,
          social_p75_ms: 800,
          social_p95_ms: 800,
          admin_samples: 0,
          admin_p75_ms: 0,
          admin_p95_ms: 0,
        },
      ])
      .mockResolvedValueOnce([]);
    await expect(getPageLoadTimeMetric()).resolves.toMatchObject({
      available: true,
      admin: { sampleCount: 0, p75Ms: null, p95Ms: null },
    });
    await expect(getPageLoadTimeMetric()).resolves.toMatchObject({ available: false });
  });

  it('rejects malformed and inconsistent percentile rows', async () => {
    queryMock.mockResolvedValue([
      {
        social_samples: 2,
        social_p75_ms: 2000,
        social_p95_ms: 1000,
        admin_samples: 0,
        admin_p75_ms: 0,
        admin_p95_ms: 0,
      },
    ]);
    await expect(getPageLoadTimeMetric()).resolves.toMatchObject({ available: false });
  });
});
