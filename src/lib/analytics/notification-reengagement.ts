import prisma from '@/lib/prisma/prisma';
import { getClickHouseClient } from '@/lib/clickhouse';

const KEY = 'notification_open_reengagement';
const DAY_MS = 86_400_000;
const OPEN_WINDOW_MS = 7 * DAY_MS;
const ACTION_WINDOW_MS = 30 * 60_000;
const PERIOD_DAYS = 30 as const;

type Delivery = { id: number; targetUserId: string; createdAt: Date; sourceUserId: string };
type OpenOutcome = {
  notification_id: string | number;
  user_id: string;
  opened_at: string;
  reengaged: string | number;
};
type Dependencies = {
  readStart: () => Promise<Date | null>;
  countDeliveries: (start: Date, end: Date) => Promise<number>;
  readEligibleDeliveries: (ids: number[], start: Date, end: Date) => Promise<Delivery[]>;
  readOpenOutcomes: (start: Date, end: Date) => Promise<OpenOutcome[]>;
};

export type NotificationReengagementMetric = {
  available: boolean;
  status: 'not_armed' | 'collecting' | 'unavailable' | 'ready';
  periodDays: 30;
  partialCoverage: boolean;
  deliveredNotifications: number;
  openedNotifications: number;
  reengagedNotifications: number;
  openRate: number | null;
  reengagementRate: number | null;
  window: { start: string | null; end: string | null };
};

function query(start: Date, end: Date): string {
  const startMs = start.getTime();
  const endMs = end.getTime() + OPEN_WINDOW_MS + ACTION_WINDOW_MS;
  return [
    'WITH opens AS (',
    " SELECT JSONExtractUInt(properties, 'notification_id') AS nid, assumeNotNull(user_id) AS uid,",
    " JSONExtractString(properties, 'session_instance_id') AS sid,",
    ' min(timestamp) AS opened_at',
    ' FROM analytics.events',
    " WHERE event_name = 'NotificationOpened' AND platform = 'web'",
    " AND user_id IS NOT NULL AND user_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractUInt(properties, 'metric_version') = 1",
    " AND JSONExtractUInt(properties, 'notification_id') > 0",
    " AND JSONExtractString(properties, 'session_instance_id') != ''",
    ` AND timestamp >= fromUnixTimestamp64Milli(${startMs})`,
    ` AND timestamp < fromUnixTimestamp64Milli(${endMs})`,
    ' GROUP BY nid, uid, sid',
    '), actions AS (',
    " SELECT assumeNotNull(user_id) AS uid, JSONExtractString(properties, 'session_instance_id') AS sid,",
    ' timestamp AS action_at',
    ' FROM analytics.events',
    " WHERE event_name IN ('QualifiedView', 'MeaningfulActionConfirmed', 'ShareInitiated')",
    " AND user_id IS NOT NULL AND user_id != ''",
    ' AND isValidJSON(properties)',
    " AND JSONExtractString(properties, 'session_instance_id') != ''",
    ` AND timestamp >= fromUnixTimestamp64Milli(${startMs})`,
    ` AND timestamp < fromUnixTimestamp64Milli(${endMs})`,
    ')',
    'SELECT o.nid AS notification_id, o.uid AS user_id, o.opened_at,',
    ' toUInt8(countIf(a.action_at >= o.opened_at AND a.action_at < o.opened_at + INTERVAL 30 MINUTE) > 0) AS reengaged',
    'FROM opens o LEFT JOIN actions a ON o.uid = a.uid AND o.sid = a.sid',
    'GROUP BY o.nid, o.uid, o.sid, o.opened_at',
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
  countDeliveries: async (start, end) => {
    const rows = await prisma.$queryRaw<{ total: bigint }[]>`
      SELECT count(*) AS total FROM "Activity"
      WHERE "createdAt" >= ${start} AND "createdAt" < ${end}
        AND "sourceUserId" <> "targetUserId"
    `;
    return Number(rows[0]?.total ?? 0);
  },
  readEligibleDeliveries: async (ids, start, end) => {
    const deliveries: Delivery[] = [];
    for (let index = 0; index < ids.length; index += 1000) {
      const batch = await prisma.activity.findMany({
        where: { id: { in: ids.slice(index, index + 1000) }, createdAt: { gte: start, lt: end } },
        select: { id: true, targetUserId: true, sourceUserId: true, createdAt: true },
      });
      deliveries.push(...batch);
    }
    return deliveries;
  },
  readOpenOutcomes: async (start, end) => {
    const client = getClickHouseClient();
    if (!client) throw new Error('ClickHouse is not configured');
    const result = await client.query({ query: query(start, end), format: 'JSONEachRow' });
    return (await result.json()) as OpenOutcome[];
  },
};

function parseUtc(value: string): number {
  const timestamp = Date.parse(value.includes('T') ? value : `${value.replace(' ', 'T')}Z`);
  if (!Number.isFinite(timestamp)) throw new Error('Invalid notification open time');
  return timestamp;
}

function validCount(value: number): boolean {
  return Number.isSafeInteger(value) && value >= 0;
}

/** Mature notification-created cohort; open within 7 days, then action within 30 minutes in the same session. */
export async function getNotificationReengagementMetric(
  now = new Date(),
  dependencies: Dependencies = defaultDependencies,
): Promise<NotificationReengagementMetric> {
  const empty: NotificationReengagementMetric = {
    available: false,
    status: 'not_armed',
    periodDays: PERIOD_DAYS,
    partialCoverage: true,
    deliveredNotifications: 0,
    openedNotifications: 0,
    reengagedNotifications: 0,
    openRate: null,
    reengagementRate: null,
    window: { start: null, end: null },
  };
  try {
    if (!Number.isFinite(now.getTime())) throw new Error('Invalid reporting time');
    const armed = await dependencies.readStart();
    if (!armed) return empty;
    const end = new Date(now.getTime() - OPEN_WINDOW_MS - ACTION_WINDOW_MS);
    if (!Number.isFinite(armed.getTime()) || armed > now) throw new Error('Invalid tracking start');
    if (armed >= end) return { ...empty, status: 'collecting' };
    const start = new Date(Math.max(armed.getTime(), end.getTime() - PERIOD_DAYS * DAY_MS));
    const deliveredNotifications = await dependencies.countDeliveries(start, end);
    if (!validCount(deliveredNotifications)) throw new Error('Invalid notification delivery count');
    const outcomes = await dependencies.readOpenOutcomes(start, end);
    const ids = [...new Set(outcomes.map((row) => Number(row.notification_id)))];
    if (!ids.every((id) => Number.isSafeInteger(id) && id > 0)) throw new Error('Invalid notification ID');
    const deliveries = await dependencies.readEligibleDeliveries(ids, start, end);
    const eligible = new Map(
      deliveries.filter((row) => row.sourceUserId !== row.targetUserId).map((row) => [row.id, row]),
    );
    const opened = new Set<number>();
    const reengaged = new Set<number>();
    for (const row of outcomes) {
      const id = Number(row.notification_id);
      const delivery = eligible.get(id);
      if (!delivery || delivery.targetUserId !== row.user_id) continue;
      const openedAt = parseUtc(row.opened_at);
      if (openedAt < delivery.createdAt.getTime() || openedAt >= delivery.createdAt.getTime() + OPEN_WINDOW_MS)
        continue;
      const action = Number(row.reengaged);
      if (action !== 0 && action !== 1) throw new Error('Invalid notification re-engagement outcome');
      opened.add(id);
      if (action === 1) reengaged.add(id);
    }
    const openedNotifications = opened.size;
    const reengagedNotifications = reengaged.size;
    if (openedNotifications > deliveredNotifications || reengagedNotifications > openedNotifications)
      throw new Error('Inconsistent notification counts');
    return {
      ...empty,
      available: true,
      status: 'ready',
      partialCoverage: start.getTime() > end.getTime() - PERIOD_DAYS * DAY_MS,
      deliveredNotifications,
      openedNotifications,
      reengagedNotifications,
      openRate: deliveredNotifications
        ? Math.round((openedNotifications / deliveredNotifications) * 10_000) / 10_000
        : null,
      reengagementRate: openedNotifications
        ? Math.round((reengagedNotifications / openedNotifications) * 10_000) / 10_000
        : null,
      window: { start: start.toISOString(), end: end.toISOString() },
    };
  } catch (error) {
    console.error('[notification-reengagement] Query unavailable:', error);
    return { ...empty, status: 'unavailable' };
  }
}

export const notificationReengagementQueryForTest = query;
