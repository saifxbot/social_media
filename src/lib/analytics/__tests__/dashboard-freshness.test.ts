import { getDashboardFreshness, NIGHTLY_JOBS } from '../dashboard-freshness';

const now = new Date('2026-10-25T12:00:00.000Z');
const row = (through: string, completed = '2026-10-25T04:00:00.000Z') => ({
  dataThrough: new Date(through),
  completedAt: new Date(completed),
});

describe('Nightly Dashboard Freshness', () => {
  it('uses the oldest successful data watermark across all three jobs', async () => {
    const rows = {
      video_analytics: row('2026-10-25T00:00:00.000Z'),
      user_metrics: row('2026-10-25T03:00:00.000Z'),
      retention_metrics: row('2026-10-25T03:30:00.000Z'),
    };
    const result = await getDashboardFreshness(now, async (key) => rows[key]);
    expect(result).toMatchObject({
      available: true,
      status: 'fresh',
      oldestDataThrough: '2026-10-25T00:00:00.000Z',
      ageHours: 12,
    });
    expect(Object.keys(result.jobs)).toEqual(NIGHTLY_JOBS);
  });

  it('marks the whole aggregation set stale when one complete job is over 36 hours behind', async () => {
    const result = await getDashboardFreshness(now, async (key) =>
      key === 'video_analytics'
        ? row('2026-10-23T23:59:00.000Z', '2026-10-24T02:00:00.000Z')
        : row('2026-10-25T03:00:00.000Z'),
    );
    expect(result.status).toBe('stale');
    expect(result.jobs.video_analytics.status).toBe('stale');
    expect(result.jobs.user_metrics.status).toBe('fresh');
  });

  it('does not treat absent migration rows as zero-hour freshness', async () => {
    const result = await getDashboardFreshness(now, async (key) =>
      key === 'retention_metrics' ? null : row('2026-10-25T00:00:00.000Z'),
    );
    expect(result.available).toBe(false);
    expect(result.status).toBe('unavailable');
    expect(result.ageHours).toBeNull();
    expect(result.jobs.retention_metrics.status).toBe('unavailable');
  });

  it('rejects future or impossible watermarks and failed reads', async () => {
    const bad = await getDashboardFreshness(now, async () => row('2026-10-26T00:00:00.000Z'));
    expect(bad.status).toBe('unavailable');
    const failed = await getDashboardFreshness(now, async () => {
      throw new Error('database down');
    });
    expect(failed.status).toBe('unavailable');
  });
});
