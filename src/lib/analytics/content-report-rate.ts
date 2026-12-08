type NegativeFeedbackCounts = {
  available: boolean;
  status: 'not_armed' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  eligibleImpressions: number;
  reportedImpressions: number;
};

export type ContentReportRateMetric = {
  available: boolean;
  status: NegativeFeedbackCounts['status'];
  periodDays: 30;
  partialCoverage: boolean;
  eligibleImpressions: number;
  reportedImpressions: number;
  reportsPer1000Impressions: number | null;
};

/** Successful feed-post reports per 1,000 eligible feed-post exposures. */
export function deriveContentReportRate(input: NegativeFeedbackCounts): ContentReportRateMetric {
  const unavailable: ContentReportRateMetric = {
    available: false,
    status: input.status === 'not_armed' ? 'not_armed' : 'unavailable',
    periodDays: 30,
    partialCoverage: input.partialCoverage,
    eligibleImpressions: 0,
    reportedImpressions: 0,
    reportsPer1000Impressions: null,
  };
  if (!input.available) return unavailable;
  if (
    input.status !== 'ready' ||
    !Number.isSafeInteger(input.eligibleImpressions) ||
    input.eligibleImpressions < 0 ||
    !Number.isSafeInteger(input.reportedImpressions) ||
    input.reportedImpressions < 0 ||
    input.reportedImpressions > input.eligibleImpressions
  )
    return { ...unavailable, status: 'unavailable' };
  return {
    available: true,
    status: 'ready',
    periodDays: 30,
    partialCoverage: input.partialCoverage,
    eligibleImpressions: input.eligibleImpressions,
    reportedImpressions: input.reportedImpressions,
    reportsPer1000Impressions:
      input.eligibleImpressions === 0
        ? null
        : Math.round((input.reportedImpressions / input.eligibleImpressions) * 100_000) / 100,
  };
}
