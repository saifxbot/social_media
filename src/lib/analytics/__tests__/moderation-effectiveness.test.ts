import prisma from '@/lib/prisma/prisma';
import {
  buildModerationEffectivenessMetrics,
  getModerationEffectivenessMetrics,
} from '@/lib/analytics/moderation-effectiveness';

jest.mock('@/lib/prisma/prisma', () => ({
  __esModule: true,
  default: {
    $queryRaw: jest.fn(),
  },
}));

const queryRaw = prisma.$queryRaw as jest.Mock;

describe('moderation effectiveness metrics', () => {
  const start = new Date('2026-09-17T12:00:00.000Z');
  const end = new Date('2026-10-17T12:00:00.000Z');

  beforeEach(() => {
    queryRaw.mockReset();
  });

  it('calculates action and appeal rates plus time-to-action percentiles', () => {
    const result = buildModerationEffectivenessMetrics(
      {
        reviewedReports: BigInt(40),
        enforcementActions: BigInt(25),
        decidedAppeals: BigInt(8),
        overturnedAppeals: BigInt(2),
        actionedReports: BigInt(20),
        medianTimeToActionHours: 1.25678,
        p95TimeToActionHours: 9.87654,
      },
      start,
      end,
    );

    expect(result).toEqual({
      reportsReviewed: 40,
      enforcementActions: 25,
      moderationActionRate: 0.625,
      appealsDecided: 8,
      appealsOverturned: 2,
      appealOverturnRate: 0.25,
      reportsWithMeasuredActionTime: 20,
      medianTimeToActionHours: 1.2568,
      p95TimeToActionHours: 9.8765,
      window: { start: start.toISOString(), end: end.toISOString() },
    });
  });

  it('returns unavailable rates and latency when no eligible records exist', () => {
    const result = buildModerationEffectivenessMetrics(
      {
        reviewedReports: 0,
        enforcementActions: 0,
        decidedAppeals: 0,
        overturnedAppeals: 0,
        actionedReports: 0,
        medianTimeToActionHours: null,
        p95TimeToActionHours: null,
      },
      start,
      end,
    );

    expect(result.moderationActionRate).toBeNull();
    expect(result.appealOverturnRate).toBeNull();
    expect(result.medianTimeToActionHours).toBeNull();
    expect(result.p95TimeToActionHours).toBeNull();
  });

  it('keeps modified appeals out of the overturned numerator', () => {
    const result = buildModerationEffectivenessMetrics(
      {
        reviewedReports: 1,
        enforcementActions: 1,
        decidedAppeals: 4,
        overturnedAppeals: 1,
        actionedReports: 1,
        medianTimeToActionHours: 2,
        p95TimeToActionHours: 2,
      },
      start,
      end,
    );

    expect(result.appealsDecided).toBe(4);
    expect(result.appealsOverturned).toBe(1);
    expect(result.appealOverturnRate).toBe(0.25);
  });

  it('passes exact window boundaries to every query cohort', async () => {
    queryRaw.mockResolvedValueOnce([
      {
        reviewedReports: BigInt(2),
        enforcementActions: BigInt(1),
        decidedAppeals: BigInt(1),
        overturnedAppeals: BigInt(0),
        actionedReports: BigInt(1),
        medianTimeToActionHours: 3,
        p95TimeToActionHours: 3,
      },
    ]);

    const result = await getModerationEffectivenessMetrics(start, end);

    expect(result.moderationActionRate).toBe(0.5);
    expect(queryRaw).toHaveBeenCalledTimes(1);
    expect(queryRaw.mock.calls[0].slice(1)).toEqual([start, end, start, end, start, end]);
  });

  it('returns a safe empty result when the query returns no row', async () => {
    queryRaw.mockResolvedValueOnce([]);

    const result = await getModerationEffectivenessMetrics(start, end);

    expect(result).toMatchObject({
      reportsReviewed: 0,
      enforcementActions: 0,
      moderationActionRate: null,
      appealsDecided: 0,
      appealsOverturned: 0,
      appealOverturnRate: null,
      reportsWithMeasuredActionTime: 0,
      medianTimeToActionHours: null,
      p95TimeToActionHours: null,
    });
  });
});
