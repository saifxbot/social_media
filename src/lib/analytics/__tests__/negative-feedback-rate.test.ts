jest.mock('@/lib/prisma/prisma', () => ({ __esModule: true, default: {} }));
jest.mock('@/lib/clickhouse', () => ({ getClickHouseClient: jest.fn() }));

import { CONTENT_SOURCE, CONTENT_TYPE, EVENTS } from '@/lib/analytics-events';
import { buildNegativeFeedbackEvent } from '../negative-feedback-event';
import { getNegativeFeedbackRateMetric } from '../negative-feedback-rate';

const now = new Date('2026-10-28T12:00:00.000Z');
const armed = new Date('2026-10-01T00:00:00.000Z');
const counts = {
  eligible_impressions: '100',
  negative_impressions: '6',
  hidden_impressions: '4',
  reported_impressions: '3',
};
const deps = (row = counts, start: Date | null = armed) => ({
  readStart: jest.fn(async () => start),
  readCounts: jest.fn(async () => [row]),
});

describe('Negative Feedback Rate', () => {
  it('records only identified feedback on an eligible homepage feed post exposure', () => {
    const event = buildNegativeFeedbackEvent({
      postId: 42,
      viewerId: 'user-1',
      exposureId: 'exposure-1',
      contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
      action: 'hide',
    });
    expect(event).toEqual({
      event_name: EVENTS.NEGATIVE_FEEDBACK,
      user_id: 'user-1',
      content_id: '42',
      properties: {
        exposure_id: 'exposure-1',
        action: 'hide',
        object_type: CONTENT_TYPE.POST,
        content_source: CONTENT_SOURCE.HOMEPAGE_FEED,
        metric_version: 1,
      },
    });
    expect(
      buildNegativeFeedbackEvent({
        postId: 42,
        viewerId: 'user-1',
        exposureId: null,
        contentSource: CONTENT_SOURCE.HOMEPAGE_FEED,
        action: 'hide',
      }),
    ).toBeNull();
    expect(
      buildNegativeFeedbackEvent({
        postId: 42,
        viewerId: 'user-1',
        exposureId: 'exposure-1',
        contentSource: CONTENT_SOURCE.CHANNEL_PAGE,
        action: 'report',
      }),
    ).toBeNull();
  });

  it('uses one post-deploy cohort and counts each negative exposure once', async () => {
    const d = deps();
    const result = await getNegativeFeedbackRateMetric(now, d);
    expect(result).toMatchObject({
      available: true,
      status: 'ready',
      partialCoverage: true,
      eligibleImpressions: 100,
      negativeImpressions: 6,
      hiddenImpressions: 4,
      reportedImpressions: 3,
      negativeFeedbackRate: 0.06,
    });
    expect(d.readCounts).toHaveBeenCalledWith(armed, now);
  });

  it('keeps valid zero exposure distinct from unavailable or unarmed', async () => {
    expect(
      await getNegativeFeedbackRateMetric(
        now,
        deps({
          eligible_impressions: '0',
          negative_impressions: '0',
          hidden_impressions: '0',
          reported_impressions: '0',
        }),
      ),
    ).toMatchObject({ available: true, status: 'ready', negativeFeedbackRate: null });
    expect(await getNegativeFeedbackRateMetric(now, deps(counts, null))).toMatchObject({
      available: false,
      status: 'not_armed',
    });
    expect(
      await getNegativeFeedbackRateMetric(
        now,
        deps({
          ...counts,
          negative_impressions: '101',
        }),
      ),
    ).toMatchObject({ available: false, status: 'unavailable' });
  });

  it('uses the rolling 30-day window after full coverage', async () => {
    const d = deps(counts, new Date('2026-08-01T00:00:00.000Z'));
    const result = await getNegativeFeedbackRateMetric(now, d);
    expect(result.partialCoverage).toBe(false);
    expect(d.readCounts.mock.calls[0][0].toISOString()).toBe('2026-09-28T12:00:00.000Z');
  });
});
