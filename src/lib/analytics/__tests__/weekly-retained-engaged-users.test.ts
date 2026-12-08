import { getWeeklyRetainedEngagedUsers } from '@/lib/analytics/weekly-retained-engaged-users';

const now = new Date('2026-11-16T12:00:00.000Z');
const counts = { first_week_users: '20', second_week_users: '15', retained_users: '8' };

describe('Weekly Retained Engaged Users', () => {
  it('uses two completed, half-open Monday-to-Monday UTC weeks', async () => {
    const runQuery = jest.fn().mockResolvedValue([counts]);
    const metric = await getWeeklyRetainedEngagedUsers(now, {
      readTrackingStart: async () => new Date('2026-10-31T10:00:00.000Z'),
      runQuery,
    });

    expect(metric).toMatchObject({
      available: true,
      status: 'ready',
      firstWeekUsers: 20,
      secondWeekUsers: 15,
      retainedUsers: 8,
      retentionRate: 0.4,
      firstWeek: { start: '2026-11-02T00:00:00.000Z', end: '2026-11-09T00:00:00.000Z' },
      secondWeek: { start: '2026-11-09T00:00:00.000Z', end: '2026-11-16T00:00:00.000Z' },
    });
    expect(runQuery.mock.calls[0][0]).toContain("'QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated'");
    expect(runQuery.mock.calls[0][0]).toContain("notEmpty(ifNull(user_id, ''))");
    expect(runQuery.mock.calls[0][1]).toEqual({
      first_start: '2026-11-02 00:00:00.000',
      second_start: '2026-11-09 00:00:00.000',
      second_end: '2026-11-16 00:00:00.000',
    });
  });

  it('does not report zero retention before two fully instrumented weeks', async () => {
    const runQuery = jest.fn();
    const metric = await getWeeklyRetainedEngagedUsers(now, {
      readTrackingStart: async () => new Date('2026-11-02T00:00:00.001Z'),
      runQuery,
    });
    expect(metric).toMatchObject({ available: false, status: 'collecting', retentionRate: null });
    expect(runQuery).not.toHaveBeenCalled();
  });

  it('remains unarmed without a deployment marker', async () => {
    const metric = await getWeeklyRetainedEngagedUsers(now, {
      readTrackingStart: async () => null,
      runQuery: jest.fn(),
    });
    expect(metric).toMatchObject({ available: false, status: 'not_armed' });
  });

  it('keeps a valid empty first week distinct from query failure', async () => {
    const marker = async () => new Date('2026-10-01T00:00:00.000Z');
    const empty = await getWeeklyRetainedEngagedUsers(now, {
      readTrackingStart: marker,
      runQuery: async () => [{ first_week_users: 0, second_week_users: 3, retained_users: 0 }],
    });
    expect(empty).toMatchObject({ available: true, status: 'ready', retainedUsers: 0, retentionRate: null });

    const failed = await getWeeklyRetainedEngagedUsers(now, {
      readTrackingStart: marker,
      runQuery: async () => [{ first_week_users: 2, second_week_users: 1, retained_users: 2 }],
    });
    expect(failed).toMatchObject({ available: false, status: 'unavailable' });
  });
});
