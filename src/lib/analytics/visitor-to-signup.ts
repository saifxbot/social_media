import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const DAY_MS = 86_400_000;
const COHORT_DAYS = 30 as const;
const CONVERSION_DAYS = 7 as const;
const METRIC_KEY = 'visitor_to_signup';

export type VisitorToSignupMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  cohortDays: 30;
  conversionDays: 7;
  partialCoverage: boolean;
  visitors: number;
  convertedVisitors: number;
  emailConvertedVisitors: number;
  googleConvertedVisitors: number;
  googleSignupsWithoutBrowserLink: number;
  conversionRate: number | null;
  trackingStartedAt: string | null;
  window: { start: string | null; end: string | null };
};

type Counts = {
  visitors: string | number;
  converted_visitors: string | number;
  email_visitors: string | number;
  google_visitors: string | number;
  unlinked_google_signups: string | number;
};
type Dependencies = {
  readStart: () => Promise<Date | null>;
  readCounts: (start: Date, end: Date, now: Date) => Promise<Counts[]>;
};

function query(start: Date, end: Date, now: Date): string {
  const startMs = start.getTime();
  const endMs = end.getTime();
  const nowMs = now.getTime();
  return [
    'WITH',
    'landing AS (',
    '  SELECT assumeNotNull(anonymous_id) AS aid, min(timestamp) AS first_at',
    '  FROM analytics.events',
    "  WHERE event_name = 'PageViewed'",
    "    AND ifNull(user_id, '') = ''",
    "    AND ifNull(anonymous_id, '') != ''",
    '    AND isValidJSON(properties)',
    "    AND JSONExtractString(properties, 'page_path') = '/'",
    '    AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    '    AND timestamp < fromUnixTimestamp64Milli(' + endMs + ')',
    '  GROUP BY aid',
    '),',
    'email_signup AS (',
    '  SELECT assumeNotNull(anonymous_id) AS aid, min(timestamp) AS signed_at',
    '  FROM analytics.events',
    "  WHERE event_name = 'AccountSignedUp'",
    "    AND ifNull(anonymous_id, '') != ''",
    '    AND isValidJSON(properties)',
    "    AND JSONExtractString(properties, 'signup_method') = 'email'",
    '    AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    '    AND timestamp < fromUnixTimestamp64Milli(' + nowMs + ')',
    '  GROUP BY aid',
    '),',
    'google_signup AS (',
    '  SELECT assumeNotNull(user_id) AS uid, min(timestamp) AS signed_at',
    '  FROM analytics.events',
    "  WHERE event_name = 'AccountSignedUp'",
    "    AND ifNull(user_id, '') != ''",
    '    AND isValidJSON(properties)',
    "    AND JSONExtractString(properties, 'signup_method') = 'google'",
    '    AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    '    AND timestamp < fromUnixTimestamp64Milli(' + nowMs + ')',
    '  GROUP BY uid',
    '),',
    'browser_link AS (',
    '  SELECT assumeNotNull(user_id) AS uid, assumeNotNull(anonymous_id) AS aid, min(timestamp) AS linked_at',
    '  FROM analytics.events',
    "  WHERE event_name = 'PageViewed'",
    "    AND ifNull(user_id, '') != ''",
    "    AND ifNull(anonymous_id, '') != ''",
    '    AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    '    AND timestamp < fromUnixTimestamp64Milli(' + nowMs + ')',
    '  GROUP BY uid, aid',
    '),',
    'linked_google AS (',
    '  SELECT g.uid, b.aid, g.signed_at',
    '  FROM google_signup AS g INNER JOIN browser_link AS b ON g.uid = b.uid',
    '  WHERE b.linked_at >= g.signed_at',
    '    AND b.linked_at < g.signed_at + INTERVAL 7 DAY',
    '),',
    'email_converted AS (',
    '  SELECT l.aid',
    '  FROM landing AS l INNER JOIN email_signup AS s ON l.aid = s.aid',
    '  WHERE s.signed_at >= l.first_at AND s.signed_at < l.first_at + INTERVAL 7 DAY',
    '),',
    'google_converted AS (',
    '  SELECT l.aid',
    '  FROM landing AS l INNER JOIN linked_google AS g ON l.aid = g.aid',
    '  WHERE g.signed_at >= l.first_at AND g.signed_at < l.first_at + INTERVAL 7 DAY',
    '),',
    'all_converted AS (',
    '  SELECT aid FROM email_converted',
    '  UNION ALL',
    '  SELECT aid FROM google_converted',
    ')',
    'SELECT',
    '  (SELECT count() FROM landing) AS visitors,',
    '  (SELECT uniqExact(aid) FROM all_converted) AS converted_visitors,',
    '  (SELECT uniqExact(aid) FROM email_converted) AS email_visitors,',
    '  (SELECT uniqExact(aid) FROM google_converted) AS google_visitors,',
    '  (SELECT countIf(signed_at < fromUnixTimestamp64Milli(' + endMs + ')) FROM google_signup)',
    '    - (SELECT uniqExactIf(uid, signed_at < fromUnixTimestamp64Milli(' +
      endMs +
      ')) FROM linked_google) AS unlinked_google_signups',
  ].join('\n');
}

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: METRIC_KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readCounts: async (start, end, now) => {
    const client = getClickHouseClient();
    if (!client) throw new Error('ClickHouse is not configured');
    const result = await client.query({ query: query(start, end, now), format: 'JSONEachRow' });
    return (await result.json()) as Counts[];
  },
};

function count(value: string | number): number {
  const parsed = Number(value);
  if (!Number.isSafeInteger(parsed) || parsed < 0 || String(value).trim() === '') {
    throw new Error('Invalid visitor-to-signup count');
  }
  return parsed;
}

export async function getVisitorToSignupMetric(
  now: Date = new Date(),
  deps: Dependencies = defaultDependencies,
): Promise<VisitorToSignupMetric> {
  const empty: VisitorToSignupMetric = {
    available: false,
    status: 'unavailable',
    cohortDays: COHORT_DAYS,
    conversionDays: CONVERSION_DAYS,
    partialCoverage: false,
    visitors: 0,
    convertedVisitors: 0,
    emailConvertedVisitors: 0,
    googleConvertedVisitors: 0,
    googleSignupsWithoutBrowserLink: 0,
    conversionRate: null,
    trackingStartedAt: null,
    window: { start: null, end: null },
  };

  try {
    if (!Number.isFinite(now.getTime())) return empty;
    const startedAt = await deps.readStart();
    if (!startedAt) return { ...empty, status: 'not_armed' };
    if (!Number.isFinite(startedAt.getTime()) || startedAt > now) return empty;
    const end = new Date(now.getTime() - CONVERSION_DAYS * DAY_MS);
    const fullStart = new Date(end.getTime() - COHORT_DAYS * DAY_MS);
    const start = new Date(Math.max(startedAt.getTime(), fullStart.getTime()));
    const trackingStartedAt = startedAt.toISOString();
    if (start >= end) return { ...empty, status: 'collecting', trackingStartedAt };
    const rows = await deps.readCounts(start, end, now);
    if (rows.length !== 1) throw new Error('Missing or ambiguous visitor-to-signup result');
    const visitors = count(rows[0].visitors);
    const convertedVisitors = count(rows[0].converted_visitors);
    const emailConvertedVisitors = count(rows[0].email_visitors);
    const googleConvertedVisitors = count(rows[0].google_visitors);
    const googleSignupsWithoutBrowserLink = count(rows[0].unlinked_google_signups);
    if (
      convertedVisitors > visitors ||
      emailConvertedVisitors > convertedVisitors ||
      googleConvertedVisitors > convertedVisitors ||
      convertedVisitors > emailConvertedVisitors + googleConvertedVisitors
    )
      throw new Error('Inconsistent visitor-to-signup counts');
    return {
      available: true,
      status: 'ready',
      cohortDays: COHORT_DAYS,
      conversionDays: CONVERSION_DAYS,
      partialCoverage: start > fullStart,
      visitors,
      convertedVisitors,
      emailConvertedVisitors,
      googleConvertedVisitors,
      googleSignupsWithoutBrowserLink,
      conversionRate: visitors ? Math.round((convertedVisitors / visitors) * 10000) / 10000 : null,
      trackingStartedAt,
      window: { start: start.toISOString(), end: end.toISOString() },
    };
  } catch (error) {
    console.error('[visitor-to-signup] Query unavailable:', error);
    return empty;
  }
}
