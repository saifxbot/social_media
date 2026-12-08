import { deriveContentReportRate } from '../content-report-rate';

const base = {
  available: true,
  status: 'ready' as const,
  periodDays: 30 as const,
  partialCoverage: false,
  eligibleImpressions: 1000,
  reportedImpressions: 7,
};

describe('Content Report Rate', () => {
  test('uses the existing matched feed-post report and exposure cohort', () => {
    expect(deriveContentReportRate(base)).toEqual({
      ...base,
      reportsPer1000Impressions: 7,
    });
    expect(
      deriveContentReportRate({ ...base, eligibleImpressions: 3, reportedImpressions: 1 }).reportsPer1000Impressions,
    ).toBe(333.33);
  });

  test('keeps a valid empty cohort distinct from unavailable tracking', () => {
    expect(deriveContentReportRate({ ...base, eligibleImpressions: 0, reportedImpressions: 0 })).toMatchObject({
      available: true,
      status: 'ready',
      reportsPer1000Impressions: null,
    });
    expect(deriveContentReportRate({ ...base, available: false, status: 'not_armed' })).toMatchObject({
      available: false,
      status: 'not_armed',
      reportsPer1000Impressions: null,
    });
  });

  test('rejects impossible counts without affecting the negative feedback metric', () => {
    expect(deriveContentReportRate({ ...base, reportedImpressions: 1001 })).toMatchObject({
      available: false,
      status: 'unavailable',
      reportsPer1000Impressions: null,
    });
  });
});
