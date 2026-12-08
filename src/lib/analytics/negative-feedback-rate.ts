import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const PERIOD_DAYS = 30 as const;
const DAY_MS = 86_400_000;
const KEY = 'negative_feedback_rate';

type Counts = {
  eligible_impressions: string | number;
  negative_impressions: string | number;
  hidden_impressions: string | number;
  reported_impressions: string | number;
};

type Dependencies = {
  readStart: () => Promise<Date | null>;
  readCounts: (start: Date, end: Date) => Promise<Counts[]>;
};

function query(start: Date, end: Date): string {
  const startMs = start.getTime();
  const endMs = end.getTime();
  return [
    'WITH exposures AS (',
    ' SELECT assumeNotNull(user_id) AS uid, assumeNotNull(content_id) AS cid,',
    " JSONExtractString(properties, 'exposure_id') AS eid, min(timestamp) AS exposed_at",
    ' FROM analytics.events',
    " WHERE event_name = 'ContentExposed'",
    " AND user_id IS NOT NULL AND user_id != ''",
    " AND content_id IS NOT NULL AND content_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractString(properties, 'object_type') = 'post'",
    " AND JSONExtractString(properties, 'content_source') = 'homepage_feed'",
    " AND JSONExtractUInt(properties, 'metric_version') = 1",
    " AND JSONExtractString(properties, 'exposure_id') != ''",
    ' AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    ' AND timestamp < fromUnixTimestamp64Milli(' + endMs + ')',
    ' GROUP BY uid, cid, eid',
    '), feedback AS (',
    ' SELECT assumeNotNull(user_id) AS uid, assumeNotNull(content_id) AS cid,',
    " JSONExtractString(properties, 'exposure_id') AS eid,",
    " JSONExtractString(properties, 'action') AS action, min(timestamp) AS feedback_at",
    ' FROM analytics.events',
    " WHERE event_name = 'NegativeFeedback'",
    " AND user_id IS NOT NULL AND user_id != ''",
    " AND content_id IS NOT NULL AND content_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractString(properties, 'object_type') = 'post'",
    " AND JSONExtractString(properties, 'content_source') = 'homepage_feed'",
    " AND JSONExtractUInt(properties, 'metric_version') = 1",
    " AND JSONExtractString(properties, 'action') IN ('hide', 'report')",
    " AND JSONExtractString(properties, 'exposure_id') != ''",
    ' AND timestamp >= fromUnixTimestamp64Milli(' + startMs + ')',
    ' AND timestamp < fromUnixTimestamp64Milli(' + endMs + ')',
    ' GROUP BY uid, cid, eid, action',
    '), matched AS (',
    ' SELECT e.uid, e.cid, e.eid, f.action',
    ' FROM exposures e INNER JOIN feedback f ON e.uid = f.uid AND e.cid = f.cid AND e.eid = f.eid',
    ' WHERE f.feedback_at >= e.exposed_at',
    ' AND f.feedback_at < e.exposed_at + INTERVAL 1 DAY',
    ')',
    'SELECT',
    ' (SELECT count() FROM exposures) AS eligible_impressions,',
    ' (SELECT uniqExact(uid, cid, eid) FROM matched) AS negative_impressions,',
    " (SELECT uniqExact(uid, cid, eid) FROM matched WHERE action = 'hide') AS hidden_impressions,",
    " (SELECT uniqExact(uid, cid, eid) FROM matched WHERE action = 'report') AS reported_impressions",
  ].join('\n');
}

const defaultDependencies: Dependencies = {
  readStart: async () => {
    const row = await prisma.analyticsMetricTracking.findUnique({
      where: { metricKey: KEY },
      select: { startedAt: true },
    });
    return row?.startedAt ?? null;
  },
  readCounts: async (start, end) => {
    const client = getClickHouseClient();
    if (!client) throw new Error('ClickHouse is not configured');
    const result = await client.query({ query: query(start, end), format: 'JSONEachRow' });
    return (await result.json()) as Counts[];
  },
};

function count(value: string | number): number {
  const n = Number(value);
  if (value === null || value === undefined || String(value).trim() === '' || !Number.isSafeInteger(n) || n < 0)
    throw new Error('Invalid negative feedback count');
  return n;
}

export async function getNegativeFeedbackRateMetric(
  now = new Date(),
  dependencies: Dependencies = defaultDependencies,
) {
  const empty = {
    available: false,
    status: 'not_armed' as 'not_armed' | 'unavailable' | 'ready',
    periodDays: PERIOD_DAYS,
    partialCoverage: true,
    eligibleImpressions: 0,
    negativeImpressions: 0,
    hiddenImpressions: 0,
    reportedImpressions: 0,
    negativeFeedbackRate: null as number | null,
    trackingStartedAt: null as string | null,
    window: { start: null as string | null, end: now.toISOString() },
  };
  try {
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid reporting time');
    const armed = await dependencies.readStart();
    if (!armed) return empty;
    if (!Number.isFinite(armed.getTime()) || armed > now) throw new Error('Invalid tracking start');
    const start = new Date(Math.max(armed.getTime(), now.getTime() - PERIOD_DAYS * DAY_MS));
    const base = {
      ...empty,
      trackingStartedAt: armed.toISOString(),
      partialCoverage: start.getTime() > now.getTime() - PERIOD_DAYS * DAY_MS,
      window: { start: start.toISOString(), end: now.toISOString() },
    };
    const rows = await dependencies.readCounts(start, now);
    if (rows.length !== 1) throw new Error('Missing or ambiguous negative feedback counts');
    const row = rows[0];
    const eligibleImpressions = count(row.eligible_impressions);
    const negativeImpressions = count(row.negative_impressions);
    const hiddenImpressions = count(row.hidden_impressions);
    const reportedImpressions = count(row.reported_impressions);
    if (
      negativeImpressions > eligibleImpressions ||
      hiddenImpressions > negativeImpressions ||
      reportedImpressions > negativeImpressions ||
      negativeImpressions > hiddenImpressions + reportedImpressions
    )
      throw new Error('Inconsistent negative feedback counts');
    return {
      ...base,
      available: true,
      status: 'ready' as const,
      eligibleImpressions,
      negativeImpressions,
      hiddenImpressions,
      reportedImpressions,
      negativeFeedbackRate: eligibleImpressions
        ? Math.round((negativeImpressions / eligibleImpressions) * 10_000) / 10_000
        : null,
    };
  } catch (error) {
    console.error('[negative-feedback-rate] Query unavailable:', error);
    return { ...empty, status: 'unavailable' as const };
  }
}
