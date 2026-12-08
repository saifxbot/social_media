jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

import { getContentHalfLifeMetric } from '../content-half-life';

const now = new Date('2026-10-28T00:00:00.000Z');
const started = new Date('2026-08-01T00:00:00.000Z');
const hour = 3_600_000;
const first = new Date('2026-09-01T00:00:00.000Z');
const second = new Date('2026-09-02T00:00:00.000Z');

const deps = (
  videos = [
    { id: 1, createdAt: first },
    { id: 2, createdAt: second },
  ],
  views = [
    { content_id: '1', first_ms: first.getTime() + hour },
    { content_id: '1', first_ms: first.getTime() + 2 * hour },
    { content_id: '1', first_ms: first.getTime() + 3 * hour },
    { content_id: '2', first_ms: second.getTime() + 4 * hour },
    { content_id: '2', first_ms: second.getTime() + 8 * hour },
  ],
) => ({
  readStart: jest.fn(async () => started),
  listVideos: jest.fn(async () => videos),
  readViews: jest.fn(async () => views),
});

describe('Content Half-Life', () => {
  it('uses the full first 30 days of post-deploy uploaded videos and the halfway view', async () => {
    const readers = deps();
    const metric = await getContentHalfLifeMetric(now, readers);
    expect(readers.listVideos).toHaveBeenCalledWith(
      new Date('2026-08-29T00:00:00.000Z'),
      new Date('2026-09-28T00:00:00.000Z'),
    );
    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      eligibleVideos: 2,
      videosWithQualifiedViews: 2,
      medianHours: 3,
      p95Hours: 3.9,
    });
  });

  it('stays unarmed or collecting until a full post-activation window exists', async () => {
    const unarmed = deps();
    unarmed.readStart.mockResolvedValueOnce(null as unknown as Date);
    expect((await getContentHalfLifeMetric(now, unarmed)).status).toBe('not_armed');

    const collecting = deps();
    collecting.readStart.mockResolvedValueOnce(new Date('2026-10-01T00:00:00.000Z'));
    expect((await getContentHalfLifeMetric(now, collecting)).status).toBe('collecting');
    expect(collecting.listVideos).not.toHaveBeenCalled();
  });

  it('returns a valid empty cohort without inventing a zero-hour median', async () => {
    const metric = await getContentHalfLifeMetric(now, deps([], []));
    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      eligibleVideos: 0,
      videosWithQualifiedViews: 0,
      medianHours: null,
      p95Hours: null,
    });
  });

  it('excludes view timestamps before creation or after day 30', async () => {
    const readers = deps(
      [{ id: 1, createdAt: first }],
      [
        { content_id: '1', first_ms: first.getTime() - hour },
        { content_id: '1', first_ms: first.getTime() + 30 * 24 * hour },
        { content_id: '1', first_ms: first.getTime() + 6 * hour },
      ],
    );
    const metric = await getContentHalfLifeMetric(now, readers);
    expect(metric).toMatchObject({ videosWithQualifiedViews: 1, medianHours: 6 });
  });

  it('marks malformed or failed data unavailable', async () => {
    const invalid = deps([{ id: 1, createdAt: first }], [{ content_id: '2', first_ms: first.getTime() }]);
    expect((await getContentHalfLifeMetric(now, invalid)).status).toBe('unavailable');
    const failed = deps();
    failed.readViews.mockRejectedValueOnce(new Error('ClickHouse down'));
    expect((await getContentHalfLifeMetric(now, failed)).status).toBe('unavailable');
  });
});
